
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

interface JwtPayload {
    userId: string;
}

export const authenticate = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    try {
        const token = req.cookies?.token;

        if (!token) {
            res.status(401).json({
                success: false,
                message: "Authentification requise. Veuillez vous connecter."
            });
            return;
        }

        const secret = process.env.JWT_SECRET;

        if (!secret) {
            res.status(500).json({
                success: false,
                message: "Configuration de l'authentification manquante."
            });
            return;
        }

        const decoded = jwt.verify(token, secret);

        if (
            typeof decoded === "string" ||
            typeof decoded.userId !== "string"
        ) {
            res.status(401).json({
                success: false,
                message: "Token invalide."
            });
            return;
        }

        const payload = decoded as JwtPayload;

        res.locals.userId = payload.userId;

        next();
    } catch (error) {
        res.status(401).json({
            success: false,
            message: "Session invalide ou expirée. Veuillez vous reconnecter."
        });
    }
};
