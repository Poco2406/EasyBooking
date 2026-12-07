import mongoose from "mongoose";

export const connectDB = async (): Promise<void> => {
    try {
        const uri = process.env.MONGODB_URI;

        if (!uri) {
            throw new Error("MONGODB_URI non définie");
        }

        await mongoose.connect(uri);

        console.log("MongoDB connecté avec succès");
    } catch (error) {
        console.error("Erreur de connexion MongoDB :", error);
        throw error;
    }
};