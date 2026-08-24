package com.app.zingbitemodels;

import java.io.Serializable;
import java.util.Date;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;

@Entity
@Table(name = "stock_requests")
public class StockRequest implements Serializable {
    private static final long serialVersionUID = 1L;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private int id;

    @Column(name = "customerId", nullable = false)
    private int customerId;

    @Column(name = "customerName")
    private String customerName;

    @Column(name = "restaurantId", nullable = false)
    private int restaurantId;

    @Column(name = "menuItemId", nullable = false)
    private int menuItemId;

    @Column(name = "menuItemName")
    private String menuItemName;

    @Column(name = "requestedQuantity", nullable = false)
    private int requestedQuantity;

    @Column(name = "availableQuantity", nullable = false)
    private int availableQuantity;

    @Column(name = "additionalQuantity", nullable = false)
    private int additionalQuantity;

    @Column(name = "status", nullable = false)
    private String status = "PENDING"; // PENDING, APPROVED, REJECTED

    @Temporal(TemporalType.TIMESTAMP)
    @Column(name = "createdAt", nullable = false)
    private Date createdAt = new Date();

    @Temporal(TemporalType.TIMESTAMP)
    @Column(name = "updatedAt")
    private Date updatedAt;

    public StockRequest() {
        super();
        this.status = "PENDING";
        this.createdAt = new Date();
    }

    public StockRequest(int customerId, String customerName, int restaurantId, int menuItemId,
                        String menuItemName, int requestedQuantity, int availableQuantity, int additionalQuantity) {
        super();
        this.customerId = customerId;
        this.customerName = customerName;
        this.restaurantId = restaurantId;
        this.menuItemId = menuItemId;
        this.menuItemName = menuItemName;
        this.requestedQuantity = requestedQuantity;
        this.availableQuantity = availableQuantity;
        this.additionalQuantity = additionalQuantity;
        this.status = "PENDING";
        this.createdAt = new Date();
    }

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public int getCustomerId() {
        return customerId;
    }

    public void setCustomerId(int customerId) {
        this.customerId = customerId;
    }

    public String getCustomerName() {
        return customerName;
    }

    public void setCustomerName(String customerName) {
        this.customerName = customerName;
    }

    public int getRestaurantId() {
        return restaurantId;
    }

    public void setRestaurantId(int restaurantId) {
        this.restaurantId = restaurantId;
    }

    public int getMenuItemId() {
        return menuItemId;
    }

    public void setMenuItemId(int menuItemId) {
        this.menuItemId = menuItemId;
    }

    public String getMenuItemName() {
        return menuItemName;
    }

    public void setMenuItemName(String menuItemName) {
        this.menuItemName = menuItemName;
    }

    public int getRequestedQuantity() {
        return requestedQuantity;
    }

    public void setRequestedQuantity(int requestedQuantity) {
        this.requestedQuantity = requestedQuantity;
    }

    public int getAvailableQuantity() {
        return availableQuantity;
    }

    public void setAvailableQuantity(int availableQuantity) {
        this.availableQuantity = availableQuantity;
    }

    public int getAdditionalQuantity() {
        return additionalQuantity;
    }

    public void setAdditionalQuantity(int additionalQuantity) {
        this.additionalQuantity = additionalQuantity;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Date getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Date createdAt) {
        this.createdAt = createdAt;
    }

    public Date getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Date updatedAt) {
        this.updatedAt = updatedAt;
    }

    @Override
    public String toString() {
        return "StockRequest [id=" + id + ", customerId=" + customerId + ", restaurantId=" + restaurantId
                + ", menuItemId=" + menuItemId + ", requestedQuantity=" + requestedQuantity
                + ", availableQuantity=" + availableQuantity + ", additionalQuantity=" + additionalQuantity
                + ", status=" + status + "]";
    }
}
