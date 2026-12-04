
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    

// src/app.ts
import express from "express";
import cors from "cors";

// src/modules/auth/auth.route.ts
import { Router } from "express";

// src/modules/auth/auth.service.ts
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// src/config/db.ts
import { Pool } from "pg";

// src/config/env.ts
import dotenv from "dotenv";
import path from "path";
dotenv.config({
  path: path.join(process.cwd(), ".env")
});
var config = {
  port: process.env.PORT,
  connectionString: process.env.DATABASE_URL,
  access_secret: process.env.ACCESS_SECRET
};
var env_default = config;

// src/config/db.ts
var pool = new Pool({
  connectionString: env_default.connectionString
});
var initDB = async () => {
  const time = (/* @__PURE__ */ new Date()).toLocaleString();
  try {
    await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                is_active BOOLEAN DEFAULT true,
                role VARCHAR(20) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    await pool.query(`
            CREATE TABLE IF NOT EXISTS events (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category VARCHAR(150) NOT NULL,
                date TIMESTAMP NOT NULL,
                location TEXT NOT NULL,

                total_seats INT NOT NULL CHECK (total_seats > 0),
                available_seats INT NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats),
                price NUMERIC(10,2) NOT NULL CHECK (price >= 0),

                organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    await pool.query(`
            CREATE OR REPLACE FUNCTION set_initial_available_seats()
            RETURNS TRIGGER AS $$
            BEGIN
                NEW.available_seats := NEW.total_seats;
                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `);
    await pool.query(`
            DROP TRIGGER IF EXISTS trg_events_set_initial_seats ON events;
            CREATE TRIGGER trg_events_set_initial_seats
            BEFORE INSERT ON events
            FOR EACH ROW
            EXECUTE FUNCTION set_initial_available_seats();
        `);
    await pool.query(`
            CREATE TABLE IF NOT EXISTS bookings (
                id SERIAL PRIMARY KEY,
                event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                attendee_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                tickets_booked INT NOT NULL CHECK (tickets_booked > 0),
                total_price NUMERIC(10,2) NOT NULL CHECK (total_price >= 0),
                status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
                
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    console.log(`Database connected on: ${time} `);
  } catch (error) {
    console.error(error);
  }
};

// src/modules/auth/auth.service.ts
var signupUserIntoDB = async (payload) => {
  const { name, email, password, role } = payload;
  const hashPassword = await bcrypt.hash(password, 10);
  const existingEmail = await pool.query(`
        SELECT * FROM users
        WHERE email = $1
    `, [email]);
  if (existingEmail.rowCount) {
    const err = new Error("Email already registered !");
    err.status = 409;
    throw err;
  }
  if (role && !["attendee", "organizer"].includes(role)) {
    const err = new Error("Invalid role. Allowed: attendee, organizer !");
    err.status = 400;
    throw err;
  }
  const result = await pool.query(`
        INSERT INTO users (name, email, password, role)
        VALUES ($1, $2, $3, COALESCE( $4, 'attendee' ))
        RETURNING *
    `, [name, email.trim().toLocaleLowerCase(), hashPassword, role]);
  delete result.rows[0].password;
  return result;
};
var loginUserFromDB = async (payload) => {
  const { email, password } = payload;
  const user = await pool.query(`
        SELECT * FROM users
        WHERE email = $1 
    `, [email]);
  if (user.rowCount === 0) {
    const err = new Error("Invalid email or password !");
    err.status = 401;
    throw err;
  }
  const matchPassword = await bcrypt.compare(password, user.rows[0].password);
  if (!matchPassword) {
    const err = new Error("Invalid email or password !");
    err.status = 401;
    throw err;
  }
  if (!user.rows[0].is_active) {
    const err = new Error("Account is inactive !");
    err.status = 401;
    throw err;
  }
  const jwtPayload = {
    id: user.rows[0].id,
    name: user.rows[0].name,
    email: user.rows[0].email,
    role: user.rows[0].role
  };
  const token = jwt.sign(jwtPayload, env_default.access_secret, { expiresIn: "1d" });
  delete user.rows[0].password;
  delete user.rows[0].is_active;
  delete user.rows[0].created_at;
  delete user.rows[0].updated_at;
  return { token, user: user.rows[0] };
};
var authService = {
  signupUserIntoDB,
  loginUserFromDB
};

// src/utils/sendResponse.ts
var sendResponse = (res, data) => {
  res.status(data.statusCode).json({
    success: data.success,
    message: data.message,
    data: data.data,
    error: data.error
  });
};
var sendResponse_default = sendResponse;

// src/modules/auth/auth.controller.ts
var signupUser = async (req, res) => {
  try {
    const result = await authService.signupUserIntoDB(req.body);
    sendResponse_default(res, {
      statusCode: 201,
      success: true,
      message: "User registered successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var loginUser = async (req, res) => {
  try {
    const result = await authService.loginUserFromDB(req.body);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Login successful !",
      data: result
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var authController = {
  signupUser,
  loginUser
};

// src/modules/auth/auth.route.ts
var router = Router();
router.post("/signup", authController.signupUser);
router.post("/login", authController.loginUser);
var authRouter = router;

// src/modules/events/event.route.ts
import { Router as Router2 } from "express";

// src/modules/events/event.service.ts
var createEventIntoDB = async (payload, organizerIdFromDC) => {
  const { title, description, category, date, location, total_seats, price } = payload;
  const checkOrganizer = await pool.query(`
        SELECT * FROM users 
        WHERE id = $1 AND role = 'organizer'
    `, [organizerIdFromDC]);
  if (checkOrganizer.rowCount === 0) {
    const err = new Error("User is not an organizer !");
    err.status = 403;
    throw err;
  }
  const result = await pool.query(`
        INSERT INTO events ( title, description, category, date, location, total_seats, available_seats, price, organizer_id )
        VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
        RETURNING *
    `, [title, description, category, date, location, total_seats, price, organizerIdFromDC]);
  return result;
};
var getAllEventsFromDB = async () => {
  const result = await pool.query(`
        SELECT * FROM events
    `);
  return result;
};
var getSingleEventFromDB = async (eventPrmId) => {
  const result = await pool.query(`
        SELECT e.id, e.title, e.description, e.category, e.date, e.location, e.total_seats, e.available_seats, e.price, e.organizer_id,
                json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS organizer, e.created_at, e.updated_at FROM events e
        JOIN users u ON u.id = e.organizer_id
        WHERE e.id = $1
    `, [eventPrmId]);
  return result;
};
var updateEventFromDB = async (payload, organizerIdFromDC) => {
  const { id, title, description, category, date, location, total_seats, price } = payload;
  const eventRes = await pool.query(`
        SELECT organizer_id FROM events 
        WHERE id = $1
    `, [id]);
  if (eventRes.rowCount === 0) {
    const err = new Error("Event not found!");
    err.status = 404;
    throw err;
  }
  if (eventRes.rows[0].organizer_id !== organizerIdFromDC) {
    const err = new Error("Not the owner of this event!");
    err.status = 403;
    throw err;
  }
  const hasAnyField = [
    title,
    description,
    category,
    date,
    location,
    total_seats,
    price
  ].some((v) => v !== void 0);
  if (!hasAnyField) {
    const err = new Error("Fields is empty to update !");
    err.status = 400;
    throw err;
  }
  let available_seats = null;
  if (total_seats !== void 0) {
    const soldRes = await pool.query(`
            SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold FROM bookings
            WHERE event_id = $1 
            AND status = 'confirmed'
        `, [id]);
    const sold = soldRes.rows[0].sold;
    if (total_seats < sold) {
      const err = new Error(`Cannot set total_seats to ${total_seats}: ${sold} already sold`);
      err.status = 409;
      throw err;
    }
    available_seats = total_seats - sold;
  }
  const result = await pool.query(`
        UPDATE events
        SET title           = COALESCE($1, title),
            description     = COALESCE($2, description),
            category        = COALESCE($3, category),
            date            = COALESCE($4, date),
            location        = COALESCE($5, location),
            total_seats     = COALESCE($6, total_seats),
            available_seats = COALESCE($7, available_seats),
            price           = COALESCE($8, price),
            updated_at      = NOW()

        WHERE id = $9 AND organizer_id = $10
        RETURNING *
    `, [
    title ?? null,
    description ?? null,
    category ?? null,
    date ?? null,
    location ?? null,
    total_seats ?? null,
    available_seats,
    price ?? null,
    id,
    organizerIdFromDC
  ]);
  return result;
};
var deleteEventFromDB = async (eventPrmId, organizerIdFromDC) => {
  const event = await pool.query(`
        SELECT organizer_id FROM events
        WHERE id = $1
    `, [eventPrmId]);
  if (event.rowCount === 0) {
    const err = new Error("Event not found !");
    err.status = 404;
    throw err;
  }
  if (event.rows[0].organizer_id !== organizerIdFromDC) {
    const err = new Error("Not the owner of this event !");
    err.status = 403;
    throw err;
  }
  const confirmed = await pool.query(`
        SELECT 1 FROM bookings 
        WHERE event_id = $1 AND status = 'confirmed' 
        LIMIT 1
    `, [eventPrmId]);
  if (confirmed.rows.length > 0) {
    const err = new Error("Event has confirmed bookings !");
    err.status = 401;
    throw err;
  }
  const result = await pool.query(`
        DELETE FROM events 
        WHERE id = $1
    `, [eventPrmId]);
  return result;
};
var eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventFromDB,
  deleteEventFromDB
};

// src/modules/events/event.controller.ts
var createEvent = async (req, res) => {
  try {
    const result = await eventService.createEventIntoDB(req.body, req.user?.id);
    sendResponse_default(res, {
      statusCode: 201,
      success: true,
      message: "Event created successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var getAllEvents = async (req, res) => {
  try {
    const result = await eventService.getAllEventsFromDB();
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event retrieved successfully !",
      data: result.rows
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var getSingleEvent = async (req, res) => {
  try {
    const result = await eventService.getSingleEventFromDB(req.params.id);
    if (result.rowCount === 0) {
      sendResponse_default(res, {
        statusCode: 404,
        success: false,
        message: "Event not found !"
      });
    }
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event retrieved successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var updateEvent = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await eventService.updateEventFromDB({ ...req.body, id }, req.user?.id);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event updated successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var deleteEvent = async (req, res) => {
  try {
    const result = await eventService.deleteEventFromDB(req.params.id, req.user?.id);
    if (result.rowCount === 0) {
      sendResponse_default(res, {
        statusCode: 404,
        success: false,
        message: "Event not found !"
      });
    }
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event deleted successfully !"
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent
};

// src/middleware/auth.middleware.ts
import jwt2 from "jsonwebtoken";
var authMiddleware = (...roles) => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return sendResponse_default(res, {
          statusCode: 401,
          success: false,
          message: "Unauthorized access !"
        });
      }
      ;
      const decode = jwt2.verify(authHeader, env_default.access_secret);
      const user = await pool.query(`
                SELECT * FROM users 
                WHERE id = $1
            `, [decode.id]);
      if (user.rowCount === 0) {
        return sendResponse_default(res, {
          statusCode: 404,
          success: false,
          message: "User not found !"
        });
      }
      ;
      if (!user.rows[0].is_active) {
        return sendResponse_default(res, {
          statusCode: 403,
          success: false,
          message: "User not verified !"
        });
      }
      ;
      if (roles.length && !roles.includes(user.rows[0].role)) {
        return sendResponse_default(res, {
          statusCode: 403,
          success: false,
          message: "You are not authorized to access this route !"
        });
      }
      req.user = decode;
      next();
    } catch (error) {
      if (error instanceof jwt2.TokenExpiredError) {
        return sendResponse_default(res, {
          statusCode: 401,
          success: false,
          message: "Token expired !"
        });
      }
      if (error instanceof jwt2.JsonWebTokenError) {
        return sendResponse_default(res, {
          statusCode: 401,
          success: false,
          message: "Invalid token !"
        });
      }
      next(error);
    }
  };
};
var auth_middleware_default = authMiddleware;

// src/types/role.type.ts
var User_Role = {
  organizer: "organizer",
  attendee: "attendee"
};

// src/modules/events/event.route.ts
var router2 = Router2();
router2.post("/", auth_middleware_default(User_Role.organizer), eventController.createEvent);
router2.get("/", eventController.getAllEvents);
router2.get("/:id", eventController.getSingleEvent);
router2.patch("/:id", auth_middleware_default(User_Role.organizer), eventController.updateEvent);
router2.delete("/:id", auth_middleware_default(User_Role.organizer), eventController.deleteEvent);
var eventRouter = router2;

// src/modules/bookings/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/bookings/booking.service.ts
var bookEventTicketsIntoDB = async (payload, userIdFromDC) => {
  const { event_id, tickets_booked } = payload;
  const eventResult = await pool.query(`
        SELECT id, organizer_id, price, available_seats, date FROM events
        WHERE id = $1 FOR UPDATE
    `, [event_id]);
  const event = eventResult.rows[0];
  if (!event) {
    const err = new Error("Event not found !");
    err.status = 404;
    throw err;
  }
  if (event.organizer_id === userIdFromDC) {
    const err = new Error("Organizers cannot booking own events !");
    err.status = 403;
    throw err;
  }
  if (new Date(event.date) < /* @__PURE__ */ new Date()) {
    const err = new Error("Event date already passed !");
    err.status = 401;
    throw err;
  }
  if (event.available_seats < tickets_booked) {
    const err = new Error("Insufficient seats available !");
    err.status = 401;
    throw err;
  }
  const total_price = Number(event.price) * tickets_booked;
  await pool.query(`
        UPDATE events
        SET available_seats = COALESCE(available_seats - $1, 0),
            updated_at = NOW()
        WHERE id = $2
    `, [tickets_booked, event_id]);
  const bookingResult = await pool.query(`
        INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
        VALUES ($1, $2, $3, $4, 'confirmed')
        RETURNING *
    `, [event_id, userIdFromDC, tickets_booked, total_price]);
  return bookingResult;
};
var getBookingsUserFromDB = async (userIdFromDC) => {
  const result = await pool.query(`
        SELECT b.id, json_build_object('id', e.id,'title', e.title, 'date', e.date,'location', e.location) AS events,
               b.tickets_booked,  b.total_price, b.status,b.created_at FROM bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.attendee_id = $1
    `, [userIdFromDC]);
  return result;
};
var cancelBookingFromDB = async (bookingPrmId, userIdFromDC) => {
  const bookingResult = await pool.query(`
        SELECT * FROM bookings 
        WHERE id = $1
    `, [bookingPrmId]);
  if (bookingResult.rowCount === 0) {
    const err = new Error("Booking not found !");
    err.status = 404;
    throw err;
  }
  const booking = bookingResult.rows[0];
  if (booking.attendee_id !== userIdFromDC) {
    const err = new Error("You are not allowed to cancel this booking");
    err.status = 403;
    throw err;
  }
  if (booking.status === "cancelled") {
    const err = new Error("Booking is already cancelled");
    err.status = 409;
    throw err;
  }
  const eventResult = await pool.query(`
        SELECT * FROM events 
        WHERE id = $1
    `, [booking.event_id]);
  if (eventResult.rows.length === 0) {
    const err = new Error("Event not found");
    err.status = 404;
    throw err;
  }
  const event = eventResult.rows[0];
  if (new Date(event.date) <= /* @__PURE__ */ new Date()) {
    const err = new Error("Cannot cancel a booking after the event has started");
    err.status = 400;
    throw err;
  }
  const cancelledBooking = await pool.query(`
        UPDATE bookings
        SET status = 'cancelled'
        WHERE id = $1
        RETURNING *
    `, [bookingPrmId]);
  await pool.query(`
        UPDATE events
        SET available_seats = available_seats + $1
        WHERE id = $2
    `, [booking.tickets_booked, booking.event_id]);
  return cancelledBooking;
};
var bookingService = {
  bookEventTicketsIntoDB,
  getBookingsUserFromDB,
  cancelBookingFromDB
};

// src/modules/bookings/booking.controller.ts
var bookEventTickets = async (req, res) => {
  try {
    const result = await bookingService.bookEventTicketsIntoDB(req.body, req.user?.id);
    sendResponse_default(res, {
      statusCode: 201,
      success: true,
      message: "Ticket booked successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var getBookingsUser = async (req, res) => {
  try {
    const result = await bookingService.getBookingsUserFromDB(req.user?.id);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Bookings retrieved successfully !",
      data: result.rows
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 401,
      success: false,
      message: error?.message,
      error
    });
  }
};
var cancelBooking = async (req, res) => {
  try {
    const result = await bookingService.cancelBookingFromDB(Number(req.params.id), req.user?.id);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Booking cancelled successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    sendResponse_default(res, {
      statusCode: 400,
      success: false,
      message: error?.message,
      error
    });
  }
};
var bookingController = {
  bookEventTickets,
  getBookingsUser,
  cancelBooking
};

// src/modules/bookings/booking.route.ts
var router3 = Router3();
router3.post("/", auth_middleware_default(User_Role.organizer, User_Role.attendee), bookingController.bookEventTickets);
router3.get("/", auth_middleware_default(User_Role.organizer, User_Role.attendee), bookingController.getBookingsUser);
router3.patch("/:id/cancel", auth_middleware_default(User_Role.organizer, User_Role.attendee), bookingController.cancelBooking);
var bookingRouter = router3;

// src/middleware/error.middleware.ts
var globalErrorHandler = ((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: err.message || "Internal Server Error"
  });
});
var error_middleware_default = globalErrorHandler;

// src/middleware/logger.middleware.ts
import fs from "fs";
var logger = ((req, res, next) => {
  const logged = `
Method: ${req.method} | URL: ${req.url} | Time: ${(/* @__PURE__ */ new Date()).toLocaleString()}`;
  fs.appendFile("logger.txt", logged, (err) => {
    console.log(err);
  });
  next();
});
var logger_middleware_default = logger;

// src/app.ts
var app = express();
var corsOptions = {
  origin: ["http://localhost:3000"],
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.text());
app.use(express.urlencoded({ extended: true }));
app.use(logger_middleware_default);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/events", eventRouter);
app.use("/api/v1/bookings", bookingRouter);
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "This is root route",
    author: "pz"
  });
});
app.use(error_middleware_default);
var app_default = app;

// src/server.ts
var serverConnect = () => {
  try {
    initDB();
    app_default.listen(env_default.port, () => {
      console.log(`Server running on PORT: ${env_default.port}`);
    });
  } catch (error) {
    console.error("Failed to connect server", error);
  }
};
serverConnect();
//# sourceMappingURL=server.js.map