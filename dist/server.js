
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    

// src/app.ts
import express from "express";
import cors from "cors";

// src/modules/users/user.route.ts
import { Router } from "express";

// src/modules/users/user.service.ts
var userCreateIntoDB = async (payload) => {
};
var userService = {
  userCreateIntoDB
};

// src/modules/users/user.controller.ts
var userCreate = async (req, res) => {
  try {
    const result = await userService.userCreateIntoDB(req.body);
    res.status(201).json({
      success: true,
      message: "User created successfully !",
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var userController = {
  userCreate
};

// src/modules/users/user.route.ts
var router = Router();
router.post("/", userController.userCreate);
var userRouter = router;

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
Method: ${req.method} | URL: ${req.url} | Time: ${(/* @__PURE__ */ new Date()).toLocaleString()}
`;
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
app.use("/api/v1/users", userRouter);
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "This is root route",
    author: "pz"
  });
});
app.use(error_middleware_default);
var app_default = app;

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
  connectionString: process.env.DATABASE_URL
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
                name VARCHAR(255),
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,

                role VARCHAR(20) DEFAULT 'attendee',

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    console.log(`Database connected on: ${time} `);
  } catch (error) {
    console.error(error);
  }
};
initDB();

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