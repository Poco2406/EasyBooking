
import { Router } from "express";

import {
    getAllRooms,
    getRoomById,
    getAvailableRooms
} from "../controllers/roomController";

const router = Router();

// GET /api/rooms : récupérer toutes les chambres actives
router.get("/", getAllRooms);

// GET /api/rooms/available : rechercher les chambres disponibles
router.get("/available", getAvailableRooms);

// GET /api/rooms/:id : récupérer une chambre précise
router.get("/:id", getRoomById);

export default router;
