import type { Request, Response } from "express";
import { bookingService } from "./booking.service";

const bookEventTickets = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.bookEventTicketsIntoDB(req.body, req.user?.id as number);

        res.status(201).json({
            success: true,
            message: "Ticket booked successfully !",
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

const getBookingsUser = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.getBookingsUserFromDB(req.user?.id as number)

        res.status(200).json({
            success: true,
            message: "Bookings retrieved successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        res.status(401).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
};

const cancelBooking = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.cancelBookingFromDB(Number(req.params.id), req.user?.id as number)

        res.status(200).json({
            success: true,
            message: "Booking cancelled successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
}

export const bookingController = {
    bookEventTickets,
    getBookingsUser,
    cancelBooking
}