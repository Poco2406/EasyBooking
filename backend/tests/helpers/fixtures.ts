import request from "supertest";
import app from "../../src/app";
import Room, { IRoom } from "../../src/models/Room";

export const VALID_PASSWORD = "Password123";

let userCounter = 0;

/** Données d'un utilisateur valide et unique. */
export const userData = (overrides: Record<string, unknown> = {}) => {
    userCounter += 1;
    return {
        username: `user${userCounter}`,
        email: `user${userCounter}@test.com`,
        password: VALID_PASSWORD,
        ...overrides
    };
};

/**
 * Crée un utilisateur et renvoie un "agent" supertest qui garde le cookie
 * de session : toutes les requêtes suivantes sont authentifiées.
 */
export const createLoggedAgent = async (overrides: Record<string, unknown> = {}) => {
    const agent = request.agent(app);
    const data = userData(overrides);
    const res = await agent.post("/api/auth/register").send(data);

    if (res.status !== 201) {
        throw new Error(`Inscription impossible : ${res.status} ${JSON.stringify(res.body)}`);
    }

    return { agent, user: res.body.data as { id: string; username: string; email: string }, data };
};

/** Jeu de chambres de test (5 actives, 1 inactive). */
export const ROOMS = [
    { roomNumber: "101", name: "Standard 101", category: "standard", capacity: 2, pricePerNight: 90, description: "Standard", equipment: ["Wi-Fi", "Télévision"] },
    { roomNumber: "102", name: "Standard 102", category: "standard", capacity: 2, pricePerNight: 90, description: "Standard", equipment: ["Wi-Fi", "Climatisation"] },
    { roomNumber: "201", name: "Supérieure 201", category: "superior", capacity: 3, pricePerNight: 120, description: "Supérieure", equipment: ["Wi-Fi", "Mini-bar", "Climatisation"] },
    { roomNumber: "301", name: "Familiale 301", category: "family", capacity: 4, pricePerNight: 160, description: "Familiale", equipment: ["Wi-Fi", "Télévision", "Climatisation"] },
    { roomNumber: "401", name: "Deluxe 401", category: "deluxe", capacity: 5, pricePerNight: 200, description: "Deluxe", equipment: ["Wi-Fi", "Mini-bar", "Espace détente"] },
    { roomNumber: "999", name: "Chambre fermée", category: "standard", capacity: 2, pricePerNight: 50, description: "Fermée", equipment: ["Wi-Fi"], isActive: false }
];

export const ACTIVE_ROOMS_COUNT = ROOMS.filter(r => r.isActive !== false).length;

/** Insère les chambres et renvoie un dictionnaire numéro -> document. */
export const seedRooms = async (): Promise<Record<string, IRoom>> => {
    const docs = (await Room.insertMany(ROOMS)) as unknown as IRoom[];
    return Object.fromEntries(docs.map(d => [d.roomNumber, d]));
};

/** Date ISO dans `days` jours, à l'heure `hour` (UTC). */
export const at = (days: number, hour: number, minutes = 0): string => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour, minutes, 0, 0);
    return d.toISOString();
};

/** Corps d'une réservation demain de `from` h à `to` h. */
export const slot = (roomId: string, from = 10, to = 12, days = 1) => ({
    roomId,
    startTime: at(days, from),
    endTime: at(days, to)
});
