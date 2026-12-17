package com.app.ai;

import org.hibernate.Session;
import org.hibernate.Transaction;

import com.app.zingbitemodels.MlPredictionLog;
import com.app.zingbiteutils.DBUtils;
import com.google.gson.Gson;
import com.google.gson.JsonObject;

public class MlPredictionLogger {
    private final Gson gson = new Gson();

    public Long log(String endpoint, String modelName, String modelVersion, Integer userId, JsonObject requestJson, JsonObject responseJson) {
        Transaction tx = null;
        try (Session session = DBUtils.openSession()) {
            tx = session.beginTransaction();
            MlPredictionLog log = new MlPredictionLog(
                modelName,
                modelVersion,
                endpoint,
                userId,
                gson.toJson(requestJson),
                gson.toJson(responseJson)
            );
            session.persist(log);
            tx.commit();
            return log.getId();
        } catch (Throwable ignored) {
            if (tx != null && tx.isActive()) {
                try { tx.rollback(); } catch (Throwable ignored2) {}
            }
            return null;
        }
    }

    public enum OutcomeStatus {
        UPDATED, NOT_FOUND, FORBIDDEN
    }

    public OutcomeStatus recordOutcomeAuthorized(long predictionId, Integer callerUserId, boolean isSuperAdmin, JsonObject outcomeJson) {
        Transaction tx = null;
        try (Session session = DBUtils.openSession()) {
            MlPredictionLog log = session.get(MlPredictionLog.class, predictionId);
            if (log == null) {
                return OutcomeStatus.NOT_FOUND;
            }
            if (log.getUserId() != null && !isSuperAdmin
                    && (callerUserId == null || !log.getUserId().equals(callerUserId))) {
                return OutcomeStatus.FORBIDDEN;
            }
            tx = session.beginTransaction();
            log.setOutcomeJson(gson.toJson(outcomeJson));
            session.merge(log);
            tx.commit();
            return OutcomeStatus.UPDATED;
        } catch (Throwable ignored) {
            if (tx != null && tx.isActive()) {
                try { tx.rollback(); } catch (Throwable ignored2) {}
            }
            return OutcomeStatus.NOT_FOUND;
        }
    }

    public boolean recordOutcome(long predictionId, JsonObject outcomeJson) {
        return recordOutcomeAuthorized(predictionId, null, true, outcomeJson) == OutcomeStatus.UPDATED;
    }
}
