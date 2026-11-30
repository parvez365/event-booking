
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
    const err = new Error("Invalid credentials !");
    err.status = 401;
    throw err;
  }
  const matchPassword = await bcrypt.compare(password, user.rows[0].password);
  if (!matchPassword) {
    const err = new Error("Invalid password !");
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
  const accessToken = jwt.sign(jwtPayload, env_default.access_secret, { expiresIn: "1d" });
  delete user.rows[0].password;
  return { accessToken, user: user.rows[0] };
};
var authService = {
  signupUserIntoDB,
  loginUserFromDB
};

// src/modules/auth/auth.controller.ts
var signupUser = async (req, res) => {
  try {
    const result = await authService.signupUserIntoDB(req.body);
    res.status(201).json({
      success: true,
      message: "User registered successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var loginUser = async (req, res) => {
  try {
    const result = await authService.loginUserFromDB(req.body);
    res.status(200).json({
      success: true,
      message: "User login successfully !",
      data: result
    });
  } catch (error) {
    res.status(400).json({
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
var createEventIntoDB = async (payload, organizerId) => {
  const { title, description, category, date, location, total_seats, price } = payload;
  const checkOrganizer = await pool.query(`
        SELECT * FROM users 
        WHERE id = $1 
        AND role = 'organizer'
    `, [organizerId]);
  if (checkOrganizer.rowCount === 0) {
    const err = new Error("User is not an organizer !");
    err.status = 403;
    throw err;
  }
  const result = await pool.query(`
        INSERT INTO events ( title, description, category, date, location, total_seats, available_seats, price, organizer_id )
        VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
        RETURNING *
    `, [title, description, category, date, location, total_seats, price, organizerId]);
  return result;
};
var getAllEventsFromDB = async () => {
  const result = await pool.query(`
        SELECT * FROM events
    `);
  return result;
};
var getSingleEventFromDB = async (id) => {
  const result = await pool.query(`
        SELECT events.*, json_build_object('id', users.id, 'name', users.name, 'email', users.email) AS organizer FROM events
        JOIN users ON users.id = events.organizer_id
        WHERE events.id = $1;
    `, [id]);
  return result;
};
var updateEventFromDB = async (payload, organizerId) => {
  const { id, title, description, category, date, location, total_seats, price } = payload;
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
      err.status = 401;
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

        WHERE organizer_id = $9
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
    organizerId
  ]);
  return result;
};
var eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventFromDB
};

// src/modules/events/event.controller.ts
var createEvent = async (req, res) => {
  try {
    const result = await eventService.createEventIntoDB(req.body, req.user?.id);
    res.status(201).json({
      success: true,
      message: "Event create successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var getAllEvents = async (req, res) => {
  try {
    const result = await eventService.getAllEventsFromDB();
    res.status(200).json({
      success: true,
      message: "Event retrieved successfully !",
      data: result.rows
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var getSingleEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await eventService.getSingleEventFromDB(id);
    if (result.rowCount === 0) {
      res.status(404).json({
        success: false,
        message: "Event not found !"
      });
    }
    res.status(200).json({
      success: true,
      message: "Event retrieved successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var updateEvent = async (req, res) => {
  try {
    const result = await eventService.updateEventFromDB(req.body, req.user?.id);
    if (result.rowCount === 0) {
      res.status(404).json({
        success: false,
        message: "Event not found !"
      });
    }
    res.status(200).json({
      success: true,
      message: "Event update successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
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
  updateEvent
};

// src/middleware/auth.middleware.ts
import jwt2 from "jsonwebtoken";
var authMiddleware = (...roles) => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized access !"
        });
      }
      const decode = jwt2.verify(authHeader, env_default.access_secret);
      const user = await pool.query(`
                SELECT * FROM users 
                WHERE id = $1
            `, [decode.id]);
      if (user.rowCount === 0) {
        return res.status(404).json({
          success: false,
          message: "User not found !"
        });
      }
      if (!user.rows[0].is_active) {
        return res.status(403).json({
          success: false,
          message: "User not verified !"
        });
      }
      if (roles.length && !roles.includes(user.rows[0].role)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to access this route !"
        });
      }
      req.user = decode;
      next();
    } catch (error) {
      if (error instanceof jwt2.TokenExpiredError) {
        return res.status(401).json({
          success: false,
          message: "Token expired"
        });
      }
      if (error instanceof jwt2.JsonWebTokenError) {
        return res.status(401).json({
          success: false,
          message: "Invalid token"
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
router2.put("/:id", auth_middleware_default(User_Role.organizer), eventController.updateEvent);
var eventRouter = router2;

// src/modules/bookings/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/bookings/booking.service.ts
var bookEventTicketsIntoDB = async (payload, userId) => {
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
  if (event.organizer_id === userId) {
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
    `, [event_id, userId, tickets_booked, total_price]);
  return bookingResult;
};
var bookingService = {
  bookEventTicketsIntoDB
};

// src/modules/bookings/booking.controller.ts
var bookEventTickets = async (req, res) => {
  try {
    const result = await bookingService.bookEventTicketsIntoDB(req.body, req.user?.id);
    res.status(201).json({
      success: true,
      message: "Ticket booked successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var bookingController = {
  bookEventTickets
};

// src/modules/bookings/booking.route.ts
var router3 = Router3();
router3.post("/", auth_middleware_default(User_Role.organizer, User_Role.attendee), bookingController.bookEventTickets);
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