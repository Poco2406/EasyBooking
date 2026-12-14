import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

import User from "../../src/models/User";
import Room from "../../src/models/Room";
import Booking from "../../src/models/Booking";

let mongo: MongoMemoryServer | undefined;

/** Démarre une base MongoDB en mémoire et y connecte Mongoose. */
export const connectTestDb = async (): Promise<void> => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    // Construit les index (email unique, numéro de chambre unique...)
    await Promise.all([User.init(), Room.init(), Booking.init()]);
};

/** Vide toutes les collections entre deux tests. */
export const clearTestDb = async (): Promise<void> => {
    const collections = Object.values(mongoose.connection.collections);
    await Promise.all(collections.map(c => c.deleteMany({})));
};

/** Ferme la connexion et arrête la base en mémoire. */
export const closeTestDb = async (): Promise<void> => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await mongo?.stop();
};
