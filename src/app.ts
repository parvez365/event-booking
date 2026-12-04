import express, {
    type Application,
    type Request,
    type Response
} from "express";
import cors from "cors";

import { authRouter } from "./modules/auth/auth.route";
import { eventRouter } from "./modules/events/event.route";
import { bookingRouter } from "./modules/bookings/booking.route";
import globalErrorHandler from "./middleware/error.middleware";
import logger from "./middleware/logger.middleware";

const app: Application = express();
const corsOptions = {
    origin: ['http://localhost:3000'],
    optionsSuccessStatus: 200
};
    app.use(cors(corsOptions));
    app.use(express.json());
    app.use(express.text());
    app.use(express.urlencoded({ extended: true }));

    app.use(logger);

    app.use("/api/v1/auth", authRouter);
    app.use("/api/v1/events", eventRouter);
    app.use("/api/v1/bookings", bookingRouter);

app.get("/", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        message: "This is root route",
        author: "pz"
    })
})

app.use(globalErrorHandler)

export default app;