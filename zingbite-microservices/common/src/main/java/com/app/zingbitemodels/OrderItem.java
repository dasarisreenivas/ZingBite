package com.app.zingbitemodels;

import java.io.Serializable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
@Entity
@Table(name="orderitem")
public class OrderItem implements Serializable{
	
	
	private static final long serialVersionUID = 1L;
	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@Column(name = "orderItemId")
	private int orderItemId;
	@Column(name = "orderId")
	private int orderId;
	@Column(name = "menuId")
	private int menuId;
	@Column(name = "quantity")
	private int quantity;
	@Column(name = "subTotal")
	private double subTotal;
	
    @Column(name = "reservedQuantity")
    private Integer reservedQuantity;
    @Column(name = "stockRequestId")
    private Integer stockRequestId;
    public int getReservedQuantity() { return reservedQuantity == null ? 0 : reservedQuantity; }
    public void setReservedQuantity(int value) { reservedQuantity = value; }
    public Integer getStockRequestId() { return stockRequestId; }
    public void setStockRequestId(Integer value) { stockRequestId = value; }

	public OrderItem() {
		super();
	}

	public OrderItem(int orderId, int menuId, int quantity, double subTotal) {
		super();
		this.orderId = orderId;
		this.menuId = menuId;
		this.quantity = quantity;
		this.subTotal = subTotal;
	}

	public OrderItem(int orderItemId, int orderId, int menuId, int quantity, double subTotal) {
		super();
		this.orderItemId = orderItemId;
		this.orderId = orderId;
		this.menuId = menuId;
		this.quantity = quantity;
		this.subTotal = subTotal;
	}

	public int getOrderItemId() {
		return orderItemId;
	}

	public void setOrderItemId(int orderItemId) {
		this.orderItemId = orderItemId;
	}

	public int getOrderId() {
		return orderId;
	}

	public void setOrderId(int orderId) {
		this.orderId = orderId;
	}

	public int getMenuId() {
		return menuId;
	}

	public void setMenuId(int menuId) {
		this.menuId = menuId;
	}

	public int getQuantity() {
		return quantity;
	}

	public void setQuantity(int quantity) {
		this.quantity = quantity;
	}

	public double getSubTotal() {
		return subTotal;
	}

	public void setSubTotal(double subTotal) {
		this.subTotal = subTotal;
	}

	@Override
	public String toString() {
		return "OrderItem [orderItemId=" + orderItemId + ", orderId=" + orderId + ", menuId=" + menuId + ", quantity="
				+ quantity + ", subTotal=" + subTotal + "]";
	}
		
}
