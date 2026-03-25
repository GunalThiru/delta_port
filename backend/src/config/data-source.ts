import { DataSource } from "typeorm";
import path from "path";

export const AppDataSource = new DataSource({
    type: "mysql",
    host: "localhost",
    port: 3306,
    username: "root",
    password: "",
    database: "delta_port",
    entities: [path.join(__dirname, "../entity/*.ts")],
    synchronize: true,
});