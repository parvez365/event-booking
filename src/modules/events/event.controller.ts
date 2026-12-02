import type { Request, Response } from "express";
import { eventService } from "./event.service";
import sendResponse from "../../utils/sendResponse";

const createEvent = async (req: Request, res: Response) => {
    try {
        const result = await eventService.createEventIntoDB(req.body, req.user?.id as number);

        sendResponse(res, {
            statusCode: 201,
            success: true,
            message: "Event created successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        sendResponse(res, {
            statusCode: 400,
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const getAllEvents = async (req: Request, res: Response) => {
    try {
        const result = await eventService.getAllEventsFromDB()

        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: "Event retrieved successfully !",
            data: result.rows
        })
    } catch (error: any) {
        sendResponse(res, {
            statusCode: 400,
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const getSingleEvent = async (req: Request, res: Response) => {
    try {
        const result = await eventService.getSingleEventFromDB(req.params.id as string);

        if (result.rowCount === 0) {
            sendResponse(res, {
                statusCode: 404,
                success: false,
                message: "Event not found !",
            })
        }

        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: "Event retrieved successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        sendResponse(res, {
            statusCode: 400,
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
            sendResponse(res, {
                statusCode: 404,
                success: false,
                message: "Event not found !",
            })
        }

        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: "Event updated successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        sendResponse(res, {
            statusCode: 400,
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const deleteEvent = async (req: Request, res: Response) => {
    try {
        const result = await eventService.deleteEventFromDB(req.params.id as string, req.user?.id as number);

        if (result.rowCount === 0) {
            sendResponse(res, {
                statusCode: 404,
                success: false,
                message: "Event not found !",
            })
        }

        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: "Event deleted successfully !",
        })
    } catch (error: any) {
        sendResponse(res, {
            statusCode: 400,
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