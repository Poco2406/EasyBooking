import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDB } from "../config/database";
import Room from "../models/Room";

dotenv.config();

const rooms = [
    {
        name: "Salle Horizon",
        capacity: 4,
        description: "Salle idéale pour les petites réunions.",
        equipment: ["Wi-Fi", "Tableau blanc"],
        isActive: true
    },
    {
        name: "Salle Atlas",
        capacity: 8,
        description: "Salle collaborative équipée d'un écran.",
        equipment: ["Écran", "Wi-Fi"],
        isActive: true
    },
    {
        name: "Salle Nova",
        capacity: 12,
        description: "Salle adaptée aux présentations et formations.",
        equipment: ["Vidéoprojecteur", "Wi-Fi"],
        isActive: true
    },
    {
        name: "Salle Orion",
        capacity: 20,
        description: "Grande salle avec visioconférence.",
        equipment: ["Visioconférence", "Écran"],
        isActive: true
    },
    {
        name: "Salle Luna",
        capacity: 2,
        description: "Petit espace de travail individuel ou en binôme.",
        equipment: ["Wi-Fi", "Prises électriques"],
        isActive: true
    },
    {
        name: "Salle Cosmos",
        capacity: 30,
        description: "Salle dédiée aux conférences et événements.",
        equipment: ["Sonorisation", "Vidéoprojecteur"],
        isActive: true
    }
];

const seedDatabase = async () => {
    try {
        await connectDB();

        for (const room of rooms) {
            await Room.updateOne(
                { name: room.name },
                { $setOnInsert: room },
                { upsert: true }
            );
        }

        console.log("6 salles de démonstration initialisées !");
    } catch (error) {
        console.error("Erreur :", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedDatabase();