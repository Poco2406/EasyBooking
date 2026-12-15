import { describe, it, expect } from "vitest";
import { Types } from "mongoose";

import User from "../../src/models/User";
import Room from "../../src/models/Room";
import Booking from "../../src/models/Booking";

// validate() s'exécute sans base de données : on teste les règles des schémas.

describe("Unitaire — modèle Booking", () => {
    const base = () => ({
        userId: new Types.ObjectId(),
        roomId: new Types.ObjectId(),
        startTime: new Date("2030-01-10T10:00:00Z"),
        endTime: new Date("2030-01-10T12:00:00Z")
    });

    it("UT-MOD-01 : une réservation valide a le statut « confirmed » par défaut", async () => {
        const booking = new Booking(base());

        await expect(booking.validate()).resolves.toBeUndefined();
        expect(booking.status).toBe("confirmed");
    });

    it("UT-MOD-02 : refuse une heure de fin antérieure ou égale à l'heure de début", async () => {
        const booking = new Booking({ ...base(), endTime: new Date("2030-01-10T10:00:00Z") });

        await expect(booking.validate()).rejects.toThrow("L'heure de fin doit être après l'heure de début");
    });

    it("UT-MOD-03 : refuse un statut hors de la liste autorisée", async () => {
        const booking = new Booking({ ...base(), status: "pending" });

        await expect(booking.validate()).rejects.toThrow(/status/);
    });
});

describe("Unitaire — modèle User", () => {
    it("UT-MOD-04 : met l'e-mail en minuscules et retire les espaces", () => {
        const user = new User({ username: "bob", email: "  Bob@Test.COM ", passwordHash: "x" });

        expect(user.email).toBe("bob@test.com");
    });

    it("UT-MOD-05 : refuse un e-mail au mauvais format", async () => {
        const user = new User({ username: "bob", email: "bob.test.com", passwordHash: "x" });

        await expect(user.validate()).rejects.toThrow(/email/);
    });
});

describe("Unitaire — modèle Room", () => {
    const room = (overrides = {}) => new Room({
        roomNumber: "101",
        name: "Test",
        category: "standard",
        capacity: 2,
        pricePerNight: 90,
        description: "Test",
        ...overrides
    });

    it("UT-MOD-06 : une chambre valide est active et sans équipement par défaut", async () => {
        const r = room();

        await expect(r.validate()).resolves.toBeUndefined();
        expect(r.isActive).toBe(true);
        expect(r.equipment).toEqual([]);
    });

    it("UT-MOD-07 : refuse une capacité inférieure à 1", async () => {
        await expect(room({ capacity: 0 }).validate()).rejects.toThrow(/capacity/);
    });

    it("UT-MOD-08 : refuse une catégorie inconnue", async () => {
        await expect(room({ category: "suite" }).validate()).rejects.toThrow(/category/);
    });
});
