import mongoose, { Schema, Document, Types } from "mongoose";

export interface IBooking extends Document {
    userId: Types.ObjectId;
    roomId: Types.ObjectId;
    startTime: Date;
    endTime: Date;
    status: "confirmed" | "cancelled";
}

const bookingSchema = new Schema<IBooking>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        roomId: {
            type: Schema.Types.ObjectId,
            ref: "Room",
            required: true
        },

        startTime: {
            type: Date,
            required: true
        },

        endTime: {
            type: Date,
            required: true
        },

        status: {
            type: String,
            enum: ["confirmed", "cancelled"],
            default: "confirmed"
        }
    },
    {
        timestamps: true
    }
);

// Vérification de la cohérence du créneau horaire
bookingSchema.pre("validate", function () {
    if (
        this.startTime &&
        this.endTime &&
        this.endTime <= this.startTime
    ) {
        this.invalidate(
            "endTime",
            "L'heure de fin doit être après l'heure de début"
        );
    }
});

// Index pour optimiser la recherche des disponibilités
bookingSchema.index({
    roomId: 1,
    status: 1,
    startTime: 1,
    endTime: 1
});

// Index pour optimiser l'historique utilisateur
bookingSchema.index({
    userId: 1,
    startTime: 1
});

export default mongoose.model<IBooking>(
    "Booking",
    bookingSchema
);