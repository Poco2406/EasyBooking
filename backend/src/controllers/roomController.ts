
import { Request, Response } from "express";
import mongoose from "mongoose";
import Room from "../models/Room";
import Booking from "../models/Booking";

// Récupérer toutes les chambres actives
export const getAllRooms = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const rooms = await Room.find({ isActive: true });

        res.status(200).json({
            success: true,
            count: rooms.length,
            data: rooms
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de la récupération des chambres."
        });
    }
};

// Récupérer une chambre précise
export const getRoomById = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const id = req.params.id;

if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
            res.status(400).json({
                success: false,
                message: "Identifiant de chambre invalide."
            });
            return;
        }

        const room = await Room.findOne({
            _id: id,
            isActive: true
        });

        if (!room) {
            res.status(404).json({
                success: false,
                message: "Chambre introuvable."
            });
            return;
        }

        res.status(200).json({
            success: true,
            data: room
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de la récupération de la chambre."
        });
    }
};

// Rechercher les chambres disponibles sur un créneau
export const getAvailableRooms = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { startTime, endTime, capacity, equipment } = req.query;

        if (
            typeof startTime !== "string" ||
            typeof endTime !== "string" ||
            isNaN(Date.parse(startTime)) ||
            isNaN(Date.parse(endTime)) ||
            new Date(endTime) <= new Date(startTime)
        ) {
            res.status(400).json({
                success: false,
                message: "Veuillez fournir une date et un créneau horaire valides."
            });
            return;
        }

        const roomFilter: Record<string, unknown> = {
            isActive: true
        };

        if (capacity !== undefined) {
            const parsedCapacity = Number(capacity);

            if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
                res.status(400).json({
                    success: false,
                    message: "La capacité demandée est invalide."
                });
                return;
            }

            roomFilter.capacity = { $gte: parsedCapacity };
        }

        if (equipment !== undefined) {
            const equipmentList = Array.isArray(equipment)
                ? equipment
                : [equipment];

            if (!equipmentList.every(item => typeof item === "string")) {
                res.status(400).json({
                    success: false,
                    message: "Les équipements demandés sont invalides."
                });
                return;
            }

            roomFilter.equipment = {
                $all: equipmentList
            };
        }

        const rooms = await Room.find(roomFilter);

        const overlappingBookings = await Booking.find({
            roomId: { $in: rooms.map(room => room._id) },
            status: "confirmed",
            startTime: { $lt: new Date(endTime) },
            endTime: { $gt: new Date(startTime) }
        }).select("roomId");

        const unavailableRoomIds = overlappingBookings.map(
            booking => booking.roomId.toString()
        );

        const availableRooms = rooms.filter(
            room => !unavailableRoomIds.includes(room._id.toString())
        );

        res.status(200).json({
            success: true,
            count: availableRooms.length,
            data: availableRooms
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de la recherche des chambres disponibles."
        });
    }
};
