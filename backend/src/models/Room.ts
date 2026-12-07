import mongoose, { Schema, Document } from "mongoose";

export interface IRoom extends Document {
    name: string;
    capacity: number;
    description: string;
    equipment: string[];
    image: string;
    isActive: boolean;
}

const roomSchema = new Schema<IRoom>(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        capacity: {
            type: Number,
            required: true,
            min: 1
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