import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { connectDB } from "../config/database";
import Room from "../models/Room";

const rooms = [
    {
        roomNumber: "101",
        name: "Chambre Standard 101",
        category: "standard",
        capacity: 2,
        pricePerNight: 90,
        description: "Chambre confortable idéale pour un séjour en couple ou en solo.",
        equipment: ["Wi-Fi", "Télévision", "Climatisation"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "102",
        name: "Chambre Standard 102",
        category: "standard",
        capacity: 2,
        pricePerNight: 90,
        description: "Chambre fonctionnelle et agréable pour deux personnes.",
        equipment: ["Wi-Fi", "Télévision", "Salle de bain"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "201",
        name: "Chambre Supérieure 201",
        category: "superior",
        capacity: 2,
        pricePerNight: 120,
        description: "Chambre spacieuse offrant un confort supplémentaire.",
        equipment: ["Wi-Fi", "Télévision", "Climatisation", "Mini-bar"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "202",
        name: "Chambre Supérieure 202",
        category: "superior",
        capacity: 2,
        pricePerNight: 120,
        description: "Chambre élégante avec des équipements supplémentaires.",
        equipment: ["Wi-Fi", "Télévision", "Mini-bar", "Salle de bain"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "301",
        name: "Chambre Familiale 301",
        category: "family",
        capacity: 4,
        pricePerNight: 160,
        description: "Grande chambre adaptée aux familles jusqu'à quatre personnes.",
        equipment: ["Wi-Fi", "Télévision", "Climatisation", "Lit double", "Lits simples"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "302",
        name: "Chambre Familiale 302",
        category: "family",
        capacity: 4,
        pricePerNight: 160,
        description: "Chambre familiale spacieuse pour partager un séjour confortable.",
        equipment: ["Wi-Fi", "Télévision", "Salle de bain", "Lit double", "Lits simples"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "401",
        name: "Chambre Deluxe 401",
        category: "deluxe",
        capacity: 3,
        pricePerNight: 200,
        description: "Chambre haut de gamme avec des prestations premium.",
        equipment: ["Wi-Fi", "Télévision", "Climatisation", "Mini-bar", "Espace détente"],
        image: "",
        isActive: true
    },
    {
        roomNumber: "402",
        name: "Chambre Deluxe 402",
        category: "deluxe",
        capacity: 3,
        pricePerNight: 200,
        description: "Chambre élégante et spacieuse pour un séjour haut de gamme.",
        equipment: ["Wi-Fi", "Télévision", "Climatisation", "Mini-bar", "Salle de bain"],
        image: "",
        isActive: true
    }
];

const seedRooms = async () => {
    try {
        await connectDB();

        for (const room of rooms) {
            await Room.updateOne(
                { roomNumber: room.roomNumber },
                { $set: room },
                { upsert: true }
            );
        }

        console.log("Les 8 chambres ont été ajoutées ou mises à jour.");
    } catch (error) {
        console.error("Erreur lors de l'ajout des chambres :", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedRooms();
