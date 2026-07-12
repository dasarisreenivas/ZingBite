import java.sql.*;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.Properties;

public class Count {
    public static void main(String[] args) throws Exception {
        String dbUser = null;
        String dbPass = null;
        String dbUrl = null;

        // Load credentials from .env
        File envFile = new File(System.getProperty("user.dir") + File.separator + "..\.env");
        if (!envFile.exists()) {
            envFile = new File("D:\\ZingBite\\.env");
        }
        if (envFile.exists()) {
            Properties props = new Properties();
            try (InputStream is = new FileInputStream(envFile)) {
                props.load(is);
                dbUser = props.getProperty("ZINGBITE_DB_USER");
                dbPass = props.getProperty("ZINGBITE_DB_PASSWORD");
                dbUrl = props.getProperty("ZINGBITE_DB_URL");
            }
        }

        // Fallback to environment variables
        if (dbUser == null) dbUser = System.getenv("ZINGBITE_DB_USER");
        if (dbPass == null) dbPass = System.getenv("ZINGBITE_DB_PASSWORD");
        if (dbUrl == null) dbUrl = System.getenv("ZINGBITE_DB_URL");

        if (dbUrl == null || dbUser == null) {
            System.err.println("Error: Database credentials not found. Set ZINGBITE_DB_USER, ZINGBITE_DB_PASSWORD, ZINGBITE_DB_URL in .env or environment.");
            System.exit(1);
        }

        System.out.println("Connecting to: " + dbUrl + " as " + dbUser);
        try (Connection conn = DriverManager.getConnection(dbUrl, dbUser, dbPass);
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT COUNT(*) FROM restaurant")) {
            if (rs.next()) {
                System.out.println("Total restaurants: " + rs.getInt(1));
            }
        }
    }
}
