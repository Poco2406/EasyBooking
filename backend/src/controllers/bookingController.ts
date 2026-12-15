
import { Request, Response } from "express";
import mongoose from "mongoose";
import Booking from "../models/Booking";
import Room from "../models/Room";

// Créer une réservation
export const createBooking = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { roomId, startTime, endTime } = req.body;
        const userId = res.locals.userId;

        // Vérifier les champs obligatoires
        if (
            typeof roomId !== "string" ||
            typeof startTime !== "string" ||
            typeof endTime !== "string"
        ) {
            res.status(400).json({
                success: false,
                message: "La chambre, la date de début et la date de fin sont obligatoires."
            });
            return;
        }

        // Vérifier l'identifiant de la chambre
        if (!mongoose.Types.ObjectId.isValid(roomId)) {
            res.status(400).json({
                success: false,
                message: "Identifiant de chambre invalide."
            });
            return;
        }

        // Vérifier les dates
        const start = new Date(startTime);
        const end = new Date(endTime);

        if (
            Number.isNaN(start.getTime()) ||
            Number.isNaN(end.getTime()) ||
            end <= start
        ) {
            res.status(400).json({
                success: false,
                message: "Le créneau horaire est invalide."
            });
            return;
        }

        // Vérifier que la chambre existe et est active
        const room = await Room.findOne({
            _id: roomId,
            isActive: true
        });

        if (!room) {
            res.status(404).json({
                success: false,
                message: "Chambre introuvable ou indisponible."
            });
            return;
        }

        // Rechercher une réservation qui chevauche le créneau demandé
        const conflictingBooking = await Booking.findOne({
            roomId,
            status: "confirmed",
            startTime: { $lt: end },
            endTime: { $gt: start }
        });

        if (conflictingBooking) {
            res.status(409).json({
                success: false,
                message: "Cette chambre est déjà réservée sur ce créneau."
            });
            return;
        }

        // Créer la réservation
        const booking = await Booking.create({
            userId,
            roomId,
            startTime: start,
            endTime: end,
            status: "confirmed"
        });

        await booking.populate(
            "roomId",
            "roomNumber name category capacity"
        );

        res.status(201).json({
            success: true,
            message: "Réservation créée avec succès.",
            data: booking
        });
    } catch (error) {
        console.error("Erreur création réservation :", error);

        res.status(500).json({
            success: false,
            message: "Erreur lors de la création de la réservation."
        });
    }
};

// Consulter les réservations de l'utilisateur connecté
export const getMyBookings = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const userId = res.locals.userId;

        const bookings = await Booking.find({ userId })
            .populate(
                "roomId",
                "roomNumber name category capacity"
            )
            .sort({ startTime: -1 });

        res.status(200).json({
            success: true,
            count: bookings.length,
            data: bookings
        });
    } catch (error) {
        console.error("Erreur récupération réservations :", error);

        res.status(500).json({
            success: false,
            message: "Erreur lors de la récupération des réservations."
        });
    }
};

// Annuler une réservation
export const cancelBooking = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const bookingId = req.params.id;
        const userId = res.locals.userId;

        // Vérifier l'identifiant
        if (
            typeof bookingId !== "string" ||
            !mongoose.Types.ObjectId.isValid(bookingId)
        ) {
            res.status(400).json({
                success: false,
                message: "Identifiant de réservation invalide."
            });
            return;
        }

        // Rechercher uniquement une réservation appartenant à l'utilisateur
        const booking = await Booking.findOne({
            _id: bookingId,
            userId
        });

        if (!booking) {
            res.status(404).json({
                success: false,
                message: "Réservation introuvable."
            });
            return;
        }

        // Vérifier que la réservation n'est pas déjà annulée
        if (booking.status === "cancelled") {
            res.status(409).json({
                success: false,
                message: "Cette réservation est déjà annulée."
            });
            return;
        }

        booking.status = "cancelled";
        await booking.save();

        res.status(200).json({
            success: true,
            message: "Réservation annulée avec succès.",
            data: booking
        });
    } catch (error) {
        console.error("Erreur annulation réservation :", error);

        res.status(500).json({
            success: false,
            message: "Erreur lors de l'annulation de la réservation."
        });
    }
};
