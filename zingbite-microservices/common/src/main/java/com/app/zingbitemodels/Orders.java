package com.app.zingbitemodels;

import java.io.Serializable;
import java.util.Date;
import jakarta.persistence.Enumerated;
import jakarta.persistence.EnumType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name ="orders")

public class Orders implements Serializable{
	private static final long serialVersionUID = 1L;
	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@Column(name ="orderId")
	private int orderId;
	@ManyToOne
	@JoinColumn(name = "restaurantRefId")
	private Restaurant restaurantId;
	@Column(name ="userId")
	private int userId;
	@Column(name ="orderTime")
	private String orderTime;
	@Column(name ="totalAmount")
	private float totalAmount;
	@Convert(converter = OrderStatusConverter.class)
	@Column(name ="orderStatus")	
	private OrderStatus orderStatus;
	@Column(name ="statusUpdatedAt")
	private Date statusUpdatedAt;
	@Column(name ="paymentMethod")
	private String paymentMethod;
	
	@Column(name ="riderId")
	private Integer riderId;

	@Column(name = "gpsProgress")
	private Double gpsProgress = 0.0;

	@Column(name = "gpsCoordinates")
	private String gpsCoordinates;

	@Column(name = "surgeMultiplier", nullable = false, columnDefinition = "float default 1.0")
	private float surgeMultiplier = 1.0f;

	@Column(name = "surgeFee", nullable = false, columnDefinition = "double default 0.0")
	private double surgeFee = 0.0;

	@Column(name = "surgeReason")
	private String surgeReason;
	
    @Column(name = "checkoutKey", unique = true, length = 100)
    private String checkoutKey;
    @Column(name = "checkoutFingerprint", length = 64)
    private String checkoutFingerprint;
    @Column(name = "deliveryAddress", length = 1000)
    private String deliveryAddress;
    @Column(name = "deliveryPhone", length = 32)
    private String deliveryPhone;
    @Column(name = "deliveryLatitude")
    private Double deliveryLatitude;
    @Column(name = "deliveryLongitude")
    private Double deliveryLongitude;
    public String getCheckoutKey() { return checkoutKey; }
    public void setCheckoutKey(String value) { checkoutKey = value; }
    public String getCheckoutFingerprint() { return checkoutFingerprint; }
    public void setCheckoutFingerprint(String value) { checkoutFingerprint = value; }
    public String getDeliveryAddress() { return deliveryAddress; }
    public void setDeliveryAddress(String value) { deliveryAddress = value; }
    public String getDeliveryPhone() { return deliveryPhone; }
    public void setDeliveryPhone(String value) { deliveryPhone = value; }
    public Double getDeliveryLatitude() { return deliveryLatitude; }
    public void setDeliveryLatitude(Double value) { deliveryLatitude = value; }
    public Double getDeliveryLongitude() { return deliveryLongitude; }
    public void setDeliveryLongitude(Double value) { deliveryLongitude = value; }

	public Orders() {
		super();
	}
	
	public Orders(Restaurant restaurantId, int userId, String orderTime, float totalAmount, OrderStatus orderStatus,
			String paymentMethod) {
		super();
		this.restaurantId = restaurantId;
		this.userId = userId;
		this.orderTime = orderTime;
		this.totalAmount = totalAmount;
		this.orderStatus = orderStatus;
		this.paymentMethod = paymentMethod;
		this.statusUpdatedAt = new Date();
	}
	
	public Orders(int orderId, Restaurant restaurantId, int userId, String orderTime, float totalAmount, OrderStatus orderStatus,
			String paymentMethod) {
		super();
		this.orderId = orderId;
		this.restaurantId = restaurantId;
		this.userId = userId;
		this.orderTime = orderTime;
		this.totalAmount = totalAmount;
		this.orderStatus = orderStatus;
		this.paymentMethod = paymentMethod;
		this.statusUpdatedAt = new Date();
	}

	public int getOrderId() {
		return orderId;
	}

	public void setOrderId(int orderId) {
		this.orderId = orderId;
	}

	public Restaurant getRestaurantId() {
		return restaurantId;
	}

	public void setRestaurantId(Restaurant restaurantId) {
		this.restaurantId = restaurantId;
	}

	public int getUserId() {
		return userId;
	}

	public void setUserId(int userId) {
		this.userId = userId;
	}

	public String getOrderTime() {
		return orderTime;
	}

	public void setOrderTime(String orderTime) {
		this.orderTime = orderTime;
	}

	public float getTotalAmount() {
		return totalAmount;
	}

	public void setTotalAmount(float totalAmount) {
		this.totalAmount = totalAmount;
	}

	public OrderStatus getOrderStatus() {
		return orderStatus;
	}

	public void setOrderStatus(OrderStatus orderStatus) {
		this.orderStatus = orderStatus;
		this.statusUpdatedAt = new Date();
	}

	public Date getStatusUpdatedAt() {
		return statusUpdatedAt;
	}

	public void setStatusUpdatedAt(Date statusUpdatedAt) {
		this.statusUpdatedAt = statusUpdatedAt;
	}

	public String getPaymentMethod() {
		return paymentMethod;
	}

	public void setPaymentMethod(String paymentMethod) {
		this.paymentMethod = paymentMethod;
	}

	public Integer getRiderId() {
		return riderId;
	}

	public void setRiderId(Integer riderId) {
		this.riderId = riderId;
	}

	public Double getGpsProgress() {
		return gpsProgress;
	}

	public void setGpsProgress(Double gpsProgress) {
		this.gpsProgress = gpsProgress;
	}

	public String getGpsCoordinates() {
		return gpsCoordinates;
	}

	public void setGpsCoordinates(String gpsCoordinates) {
		this.gpsCoordinates = gpsCoordinates;
	}

	public float getSurgeMultiplier() {
		return surgeMultiplier;
	}

	public void setSurgeMultiplier(float surgeMultiplier) {
		this.surgeMultiplier = surgeMultiplier;
	}

	public double getSurgeFee() {
		return surgeFee;
	}

	public void setSurgeFee(double surgeFee) {
		this.surgeFee = surgeFee;
	}

	public String getSurgeReason() {
		return surgeReason;
	}

	public void setSurgeReason(String surgeReason) {
		this.surgeReason = surgeReason;
	}

	@Override
	public String toString() {
		return "Orders [orderId=" + orderId + ", restaurantId=" + restaurantId + ", userId=" + userId + ", orderTime="
				+ orderTime + ", totalAmount=" + totalAmount + ", orderStatus=" + orderStatus + ", paymentMethod="
				+ paymentMethod + "]";
	}
	
	
}
