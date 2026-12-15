
import mongoose, { Schema, Document } from "mongoose";

export interface IRoom extends Document {
    roomNumber: string;
    name: string;
    category: "standard" | "superior" | "family" | "deluxe";
    capacity: number;
    pricePerNight: number;
    description: string;
    equipment: string[];
    image: string;
    isActive: boolean;
}

const roomSchema = new Schema<IRoom>(
    {
        roomNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        category: {
            type: String,
            enum: ["standard", "superior", "family", "deluxe"],
            required: true
        },

        capacity: {
            type: Number,
            required: true,
            min: 1
        },

        pricePerNight: {
            type: Number,
            required: true,
            min: 0
        },

        description: {
            type: String,
            required: true
        },

        equipment: {
            type: [String],
            default: []
        },

        image: {
            type: String,
            default: ""
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model<IRoom>("Room", roomSchema);
