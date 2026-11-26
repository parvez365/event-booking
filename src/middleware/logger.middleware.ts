import type {
    NextFunction,
    Request,
    Response
} from "express";
import fs from "fs";

const logger = ((req: Request, res: Response, next: NextFunction) => {
  const logged = `\nMethod: ${req.method} | URL: ${req.url} | Time: ${new Date().toLocaleString()}\n`;
    fs.appendFile("logger.txt", logged, (err) => {
        console.log(err);
    })
    next();
});

export default logger;