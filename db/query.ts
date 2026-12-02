import { Pool } from "mariadb";

export async function query(pool: Pool, sql: string, vars: (string | number)[]) {
    const connection = await pool.getConnection();
    try {
        return await connection.query(sql, vars);
    } finally {
        // Always return the connection to the pool, even if the query fails
        connection.release();
    }
}

export default query;
