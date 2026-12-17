package com.app.zingbiteutils;

import com.app.zingbitemodels.GroupRoomState;
import com.google.gson.Gson;
import jakarta.persistence.LockModeType;
import java.util.*;
import java.util.function.Consumer;
import org.hibernate.Session;

public class GroupOrderManager {
    public static class GroupRoom {
        public int roomId;
        public String roomCode;
        public int restaurantId;
        public int hostId;
        public boolean isActive = true;
        public Set<Integer> participants = new HashSet<>();
        public Map<Integer, Map<Integer, Integer>> userCarts = new HashMap<>();
    }
    private static final Gson GSON = new Gson();

    public static GroupRoom createRoom(int restaurantId, int hostId) {
        try (Session session = DBUtils.openSession()) {
            var tx = session.beginTransaction();
            try {
                session.createMutationQuery("delete from GroupRoomState where expiresAt < :now").setParameter("now", new Date()).executeUpdate();
                GroupRoom room = new GroupRoom();
                room.restaurantId = restaurantId;
                room.hostId = hostId;
                room.roomCode = UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase(Locale.ROOT);
                room.participants.add(hostId);
                room.userCarts.put(hostId, new HashMap<>());
                GroupRoomState state = new GroupRoomState();
                state.code = room.roomCode;
                state.expiresAt = new Date(System.currentTimeMillis() + 24 * 60 * 60 * 1000L);
                session.persist(state);
                session.flush();
                room.roomId = state.id;
                state.payload = GSON.toJson(room);
                tx.commit();
                return room;
            } catch (RuntimeException e) { if (tx.isActive()) tx.rollback(); throw e; }
        }
    }

    public static GroupRoom getRoomById(int id) {
        try (Session session = DBUtils.openSession()) { return decode(session.get(GroupRoomState.class, id)); }
    }

    public static GroupRoom getRoomByCode(String code) {
        if (code == null) return null;
        try (Session session = DBUtils.openSession()) {
            return decode(session.createQuery("from GroupRoomState where code = :code", GroupRoomState.class)
                    .setParameter("code", code.trim().toUpperCase(Locale.ROOT)).uniqueResult());
        }
    }

    public static GroupRoom update(int id, Consumer<GroupRoom> mutation) {
        try (Session session = DBUtils.openSession()) {
            var tx = session.beginTransaction();
            try {
                GroupRoomState state = session.find(GroupRoomState.class, id, LockModeType.PESSIMISTIC_WRITE);
                GroupRoom room = decode(state);
                if (room == null) throw new IllegalArgumentException("Room has expired");
                mutation.accept(room);
                state.payload = GSON.toJson(room);
                tx.commit();
                return room;
            } catch (RuntimeException e) { if (tx.isActive()) tx.rollback(); throw e; }
        }
    }

    public static void removeRoom(int id) {
        try (Session session = DBUtils.openSession()) {
            var tx = session.beginTransaction();
            try {
                session.createMutationQuery("delete from GroupRoomState where id = :id").setParameter("id", id).executeUpdate();
                tx.commit();
            } catch (RuntimeException e) { if (tx.isActive()) tx.rollback(); throw e; }
        }
    }

    private static GroupRoom decode(GroupRoomState state) {
        return state == null || state.expiresAt.before(new Date()) ? null : GSON.fromJson(state.payload, GroupRoom.class);
    }
}
