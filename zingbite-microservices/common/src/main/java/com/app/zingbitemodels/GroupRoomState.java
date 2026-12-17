package com.app.zingbitemodels;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import java.io.Serializable;
import java.util.Date;

/**
 * Persistent shared state for collaborative group order rooms.
 */
@Entity
@Table(name = "group_order_rooms")
public class GroupRoomState implements Serializable {

    private static final long serialVersionUID = 1L;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    public int id;

    @Column(name = "code", nullable = false, unique = true, length = 32)
    public String code;

    @Temporal(TemporalType.TIMESTAMP)
    @Column(name = "expiresAt", nullable = false)
    public Date expiresAt;

    @Column(name = "payload", columnDefinition = "TEXT")
    public String payload;

    public GroupRoomState() {}
}
