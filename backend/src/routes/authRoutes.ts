
import { Router } from "express";

import {
    register,
    login,
    logout,
    getMe
} from "../controllers/authController";

import { authenticate } from "../middlewares/authMiddleware";

const router = Router();

// Inscription
router.post("/register", register);

// Connexion
router.post("/login", login);

// Déconnexion
router.post("/logout", logout);

// Informations de l'utilisateur connecté
router.get("/me", authenticate, getMe);

export default router;
