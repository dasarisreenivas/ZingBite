package com.app.zingbiteutils;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.Properties;

import org.hibernate.Session;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderHistory;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbitemodels.Job;
import com.app.zingbitemodels.Application;
import com.app.zingbitemodels.RestaurantRequest;
import com.app.zingbitemodels.EmailNotification;
import com.app.zingbitemodels.ChatMessage;
import com.app.zingbitemodels.ContactMessage;
import com.app.zingbitemodels.OrderStatusConverter;
import com.app.zingbitemodels.Payment;
import com.app.zingbitemodels.AnalyticsEvent;
import com.app.zingbitemodels.OrderStatusLog;
import com.app.zingbitemodels.WishlistItem;
import com.app.zingbitemodels.Review;
import com.app.zingbitemodels.Notification;
import com.app.zingbitemodels.ComboMapping;
import com.app.zingbitemodels.MlModelRegistry;
import com.app.zingbitemodels.MlPredictionLog;
import com.app.zingbitemodels.MlTrainingRun;
import com.app.zingbitemodels.StockRequest;

	public class DBUtils {

    private static final Logger LOGGER = LoggerFactory.getLogger(DBUtils.class);

	private static SessionFactory sf;

	static {
		loadEnvFile();

		try {
			boolean testing = Boolean.getBoolean("zingbite.test");
            String dbUser = testing ? "sa" : getEnvRequired("ZINGBITE_DB_USER");
			String dbPass = testing ? "" : getEnvRequired("ZINGBITE_DB_PASSWORD");
			String dbUrl = testing ? "jdbc:h2:mem:zingbite;MODE=MySQL;NON_KEYWORDS=USER;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000" : getEnvRequired("ZINGBITE_DB_URL");

			Configuration config = new Configuration().configure("hibernate.cfg.xml")
									.setProperty("hibernate.connection.username", dbUser)
									.setProperty("hibernate.connection.password", dbPass)
									.setProperty("hibernate.connection.url", dbUrl)
									.addAnnotatedClass(Menu.class)
									.addAnnotatedClass(OrderHistory.class)
									.addAnnotatedClass(Orders.class)
									.addAnnotatedClass(OrderItem.class)
									.addAnnotatedClass(Restaurant.class)
									.addAnnotatedClass(User.class)
									.addAnnotatedClass(Job.class)
									.addAnnotatedClass(Application.class)
									.addAnnotatedClass(RestaurantRequest.class)
									.addAnnotatedClass(EmailNotification.class)
									.addAnnotatedClass(ChatMessage.class)
									.addAnnotatedClass(ContactMessage.class)
									.addAnnotatedClass(OrderStatusConverter.class)
									.addAnnotatedClass(Payment.class)
									.addAnnotatedClass(AnalyticsEvent.class)
									.addAnnotatedClass(OrderStatusLog.class)
									.addAnnotatedClass(WishlistItem.class)
									.addAnnotatedClass(Review.class)
									.addAnnotatedClass(Notification.class)
									.addAnnotatedClass(ComboMapping.class)
									.addAnnotatedClass(MlModelRegistry.class)
									.addAnnotatedClass(MlPredictionLog.class)
									.addAnnotatedClass(MlTrainingRun.class)
									.addAnnotatedClass(StockRequest.class)
                                    .addAnnotatedClass(com.app.zingbitemodels.GroupRoomState.class);
			if (testing) {
                config.setProperty("hibernate.connection.driver_class", "org.h2.Driver");
                config.setProperty("hibernate.dialect", "org.hibernate.dialect.H2Dialect");
                config.setProperty("hibernate.hbm2ddl.auto", "create-drop");
            } else {
                String defaultSchemaMode = "production".equalsIgnoreCase(AppConfig.get("ZINGBITE_ENVIRONMENT", "development"))
                        ? "validate"
                        : "update";
                config.setProperty("hibernate.hbm2ddl.auto", AppConfig.get("ZINGBITE_SCHEMA_MODE", defaultSchemaMode));
            }
            sf = config.buildSessionFactory();
			LOGGER.info("session factory created successfully");

		} catch (Exception e) {
			throw new ExceptionInInitializerError(e);
		}
	}

	public static void loadEnvFile() {
        if (Boolean.getBoolean("zingbite.test")) return;
		java.io.File envFile = null;
		String[] searchPaths = {
			System.getProperty("catalina.base"),
			System.getProperty("wtp.deploy"),
			System.getProperty("user.dir"),
			".",
			"..",
			"../..",
			"../../..",
			System.getProperty("user.home") + System.getProperty("file.separator") + "ZingBite",
			System.getenv("ZINGBITE_HOME")
		};
		for (String path : searchPaths) {
			if (path == null) continue;
			envFile = new java.io.File(path, ".env");
			if (envFile.exists()) break;
		}
		if (envFile == null || !envFile.exists()) {
			envFile = new java.io.File(".." + System.getProperty("file.separator") + ".." + System.getProperty("file.separator") + ".." + System.getProperty("file.separator") + ".env");
		}
		if (envFile.exists()) {
			try (InputStream is = new FileInputStream(envFile)) {
				Properties props = new Properties();
				props.load(is);
				for (String key : props.stringPropertyNames()) {
					if (System.getenv(key) == null) {
						System.setProperty(key, props.getProperty(key));
					}
				}
				LOGGER.info("[DBUtils] Loaded " + props.size() + " config entries from " + envFile.getAbsolutePath());
			} catch (Exception e) {
				LOGGER.warn("[DBUtils] Could not load .env file: " + e.getMessage());
			}
		} else {
			LOGGER.info("[DBUtils] No .env file found, using system env vars / defaults");
		}
	}

	private static String getEnv(String key, String fallback) {
		String val = System.getenv(key);
		if (val == null || val.isEmpty()) {
			val = System.getProperty(key);
		}
		return (val != null && !val.isEmpty()) ? val : fallback;
	}

	private static String getEnvRequired(String key) {
		String val = System.getenv(key);
		if (val == null || val.isEmpty()) {
			val = System.getProperty(key);
		}
		if (val == null || val.isEmpty()) {
			throw new RuntimeException("Required environment variable not set: " + key
				+ ". Please set it in your .env file or system environment.");
		}
		return val;
	}

	public static SessionFactory getSessionFactory() {
		return sf;
	}

	public static Session openSession() {
		return getSessionFactory().openSession();
	}

	public static void closeFactory() {
		if (sf != null && !sf.isClosed()) {
			sf.close();
		}
	}

}
