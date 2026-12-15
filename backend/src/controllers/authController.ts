
import { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User";

const getJwtSecret = (): string => {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
        throw new Error("JWT_SECRET non définie.");
    }

    return secret;
};

// Récupérer la durée du JWT depuis le fichier .env
const getJwtExpiresIn = (): string => {
    return process.env.JWT_EXPIRES_IN || "24h";
};

// Convertir la durée en millisecondes pour le cookie
const getJwtMaxAge = (): number => {
    const duration = getJwtExpiresIn();
    const match = duration.match(/^(\d+)(s|m|h|d)$/);

    if (!match) {
        throw new Error("Format JWT_EXPIRES_IN invalide.");
    }

    const value = Number(match[1]);
    const unit = match[2];

    const multipliers: Record<string, number> = {
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000
    };

    return value * multipliers[unit];
};

// Définir le cookie d'authentification
const setAuthCookie = (res: Response, token: string): void => {
    res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: getJwtMaxAge()
    });
};

// Générer le token JWT
const generateToken = (userId: string): string => {
    return jwt.sign(
        { userId },
        getJwtSecret(),
        {
            expiresIn: getJwtExpiresIn() as jwt.SignOptions["expiresIn"]
        }
    );
};

// Inscription
export const register = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { username, email, password } = req.body;

        if (
            typeof username !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            res.status(400).json({
                success: false,
                message: "Tous les champs sont obligatoires."
            });
            return;
        }

        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanUsername.length < 2 || cleanUsername.length > 50) {
            res.status(400).json({
                success: false,
                message: "Le nom d'utilisateur doit contenir entre 2 et 50 caractères."
            });
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            res.status(400).json({
                success: false,
                message: "Adresse e-mail invalide."
            });
            return;
        }

        if (
            password.length < 8 ||
            !/[A-Z]/.test(password) ||
            !/[a-z]/.test(password) ||
            !/[0-9]/.test(password)
        ) {
            res.status(400).json({
                success: false,
                message: "Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre."
            });
            return;
        }

        const existingUser = await User.findOne({ email: cleanEmail });

        if (existingUser) {
            res.status(409).json({
                success: false,
                message: "Cette adresse e-mail est déjà utilisée."
            });
            return;
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const user = await User.create({
            username: cleanUsername,
            email: cleanEmail,
            passwordHash
        });

        const token = generateToken(user._id.toString());
        setAuthCookie(res, token);

        res.status(201).json({
            success: true,
            message: "Compte créé avec succès.",
            data: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        });
    } catch (error) {
        console.error("Erreur inscription :", error);

        res.status(500).json({
            success: false,
            message: "Erreur lors de la création du compte."
        });
    }
};

// Connexion
export const login = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            res.status(400).json({
                success: false,
                message: "Adresse e-mail et mot de passe obligatoires."
            });
            return;
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase()
        }).select("+passwordHash");

        if (!user) {
            res.status(401).json({
                success: false,
                message: "Identifiants incorrects."
            });
            return;
        }

        const passwordIsValid = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordIsValid) {
            res.status(401).json({
                success: false,
                message: "Identifiants incorrects."
            });
            return;
        }

        const token = generateToken(user._id.toString());
        setAuthCookie(res, token);

        res.status(200).json({
            success: true,
            message: "Connexion réussie.",
            data: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        });
    } catch (error) {
        console.error("Erreur connexion :", error);

        res.status(500).json({
            success: false,
            message: "Erreur lors de la connexion."
        });
    }
};

// Déconnexion
export const logout = (
    req: Request,
    res: Response
): void => {
    res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax"
    });

    res.status(200).json({
        success: true,
        message: "Déconnexion réussie."
    });
};

// Vérifier la session
export const getMe = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const userId = res.locals.userId;
        const user = await User.findById(userId);

        if (!user) {
            res.status(404).json({
                success: false,
                message: "Utilisateur introuvable."
            });
            return;
        }

        res.status(200).json({
            success: true,
            data: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Erreur lors de la récupération du profil."
        });
    }
};
