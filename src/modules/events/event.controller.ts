import type { Request, Response } from "express";
import { eventService } from "./event.service";

const createEvent = async (req: Request, res: Response) => {
    try {
        const result = await eventService.createEventIntoDB(req.body)
        
        res.status(201).json({
            success: true,
            message: "Event create successfully !",
            // data: 
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
}

export const eventController = {
    createEvent
}