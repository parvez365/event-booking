import type { Request, Response } from "express";
import { bookingService } from "./booking.service";
import sendResponse from "../../utils/sendResponse";

const bookEventTickets = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.bookEventTicketsIntoDB(req.body, req.user?.id as number);

        sendResponse(res, {
            statusCode: 201,
            success: true,
            message: "Ticket booked successfully !",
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

const getBookingsUser = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.getBookingsUserFromDB(req.user?.id as number)

        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: result.rowCount ? "Bookings retrieved successfully !" : "You are not authorized to access this route !",
            data: result.rows
        })
    } catch (error: any) {
        sendResponse(res, {
            statusCode: 401,
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const cancelBooking = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.cancelBookingFromDB(Number(req.params.id), req.user?.id as number)

        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: "Booking cancelled successfully !",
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

export const bookingController = {
    bookEventTickets,
    getBookingsUser,
    cancelBooking
}