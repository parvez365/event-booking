import type { Request, Response } from "express";
import { eventService } from "./event.service";

const createEvent = async (req: Request, res: Response) => {
    try {
        const result = await eventService.createEventIntoDB(req.body, req.user?.id as number);

        res.status(201).json({
            success: true,
            message: "Event create successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const getAllEvents = async (req: Request, res: Response) => {
    try {
        const result = await eventService.getAllEventsFromDB()

        res.status(200).json({
            success: true,
            message: "Event retrieved successfully !",
            data: result.rows
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const getSingleEvent = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const result = await eventService.getSingleEventFromDB(id as string)

        if (result.rowCount === 0) {
            res.status(404).json({
                success: false,
                message: "Event not found !"
            })
        }

        res.status(200).json({
            success: true,
            message: "Event retrieved successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const updateEvent = async (req: Request, res: Response) => {
    try {
        const result = await eventService.updateEventFromDB(req.body, req.user?.id as number);

        if (result.rowCount === 0) {
            res.status(404).json({
                success: false,
                message: "Event not found !",
            });
        }

        res.status(200).json({
            success: true,
            message: "Event update successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const deleteEvent = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const result = await eventService.deleteEventFromDB(id as string, req.user?.id as number);

        if (result.rowCount === 0) {
            res.status(404).json({
                success: false,
                message: "Event not found !",
            });
        }

        res.status(200).json({
            success: true,
            message: "Event deleted successfully !"
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
};

export const eventController = {
    createEvent,
    getAllEvents,
    getSingleEvent,
    updateEvent,
    deleteEvent
}