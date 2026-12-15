
import { Router } from "express";

import {
    createBooking,
    getMyBookings,
    cancelBooking
} from "../controllers/bookingController";

import { authenticate } from "../middlewares/authMiddleware";

const router = Router();

// Toutes les routes de réservation nécessitent une authentification
router.use(authenticate);

// POST /api/bookings : créer une réservation
router.post("/", createBooking);

// GET /api/bookings/my-bookings : consulter ses réservations
router.get("/my-bookings", getMyBookings);

// PATCH /api/bookings/:id/cancel : annuler une réservation
router.patch("/:id/cancel", cancelBooking);

export default router;
