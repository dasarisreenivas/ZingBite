package com.app.zingbitemodels;

import java.io.Serializable;
import java.util.Date;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Transient;
import jakarta.persistence.PostLoad;

@Entity
@Table(name = "menu")
public class Menu implements Serializable {

	private static final long serialVersionUID = 1L;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@Column(name = "MENUID", nullable = false)
	private int menuId;

	// FK mapping
	@ManyToOne
	@JoinColumn(name = "RESTAURANTID", nullable = false)
	private Restaurant restaurant;

	@Column(name = "MENUNAME", nullable = false)
	private String menuName;

	@Column(name = "PRICE", nullable = false)
	private double price;

	@Column(name = "ITEMDESCRIPTION", nullable = false)
	private String description;

	@Column(name = "ISAVAILABLE", nullable = false)
	private boolean isAvailable;

	@Column(name = "IMAGEPATH", nullable = false)
	private String imagePath;

	@Column(name = "ITEMTYPE", nullable = true)
	private String type = "ITEM";

	@Column(name = "FOOD_TYPE", nullable = true, columnDefinition = "varchar(50) default 'veg'")
	private String foodType = "veg";

	@Column(name = "PREPARATIONTIME", nullable = false, columnDefinition = "int default 30")
	private int preparationTime = 30;

	@Column(name = "QUANTITY", nullable = false, columnDefinition = "int default 50")
	private int quantity = 50;

	@Column(name = "SERVES", nullable = false, columnDefinition = "int default 1")
	private int serves = 1;

	@Temporal(TemporalType.TIMESTAMP)
	@Column(name = "CREATEDAT", nullable = false, updatable = false,
			columnDefinition = "timestamp default CURRENT_TIMESTAMP")
	private Date createdAt = new Date();

	@Transient
	private String itemType = "ITEM";

	@Transient
	private java.util.List<Integer> constituentItems = new java.util.ArrayList<>();

	@PostLoad
	public void postLoad() {
		this.itemType = this.type;
	}

	@PrePersist
	public void prePersist() {
		if (createdAt == null) createdAt = new Date();
		if (preparationTime <= 0) preparationTime = 30;
		if (quantity < 0) quantity = 0;
		if (serves <= 0) serves = 1;
	}

	public Menu() {
		this.type = "ITEM";
		this.itemType = "ITEM";
		this.quantity = 50;
		this.serves = 1;
	}

	public Menu(Restaurant restaurant, String menuName, double price, String description, boolean isAvailable,
			String imagePath) {

		this.restaurant = restaurant;
		this.menuName = menuName;
		this.price = price;
		this.description = description;
		this.isAvailable = isAvailable;
		this.imagePath = imagePath;
		this.type = "ITEM";
		this.itemType = "ITEM";
		this.quantity = 50;
		this.serves = 1;
	}

	public Menu(Restaurant restaurant, String menuName, double price, String description, boolean isAvailable,
			String imagePath, int quantity) {

		this.restaurant = restaurant;
		this.menuName = menuName;
		this.price = price;
		this.description = description;
		this.isAvailable = isAvailable;
		this.imagePath = imagePath;
		this.type = "ITEM";
		this.itemType = "ITEM";
		this.quantity = quantity;
		this.serves = 1;
	}

	public Menu(Restaurant restaurant, String menuName, double price, String description, boolean isAvailable,
			String imagePath, int quantity, int serves) {

		this.restaurant = restaurant;
		this.menuName = menuName;
		this.price = price;
		this.description = description;
		this.isAvailable = isAvailable;
		this.imagePath = imagePath;
		this.type = "ITEM";
		this.itemType = "ITEM";
		this.quantity = quantity;
		this.serves = serves > 0 ? serves : 1;
	}

	public String getType() {
		return type;
	}

	public void setType(String type) {
		this.type = type;
		this.itemType = type;
	}

	public String getItemType() {
		return itemType != null ? itemType : type;
	}

	public void setItemType(String itemType) {
		this.itemType = itemType;
		this.type = itemType;
	}

	public String getFoodType() {
		return foodType != null && !foodType.trim().isEmpty() ? foodType : "veg";
	}

	public void setFoodType(String foodType) {
		this.foodType = foodType != null ? foodType.trim().toLowerCase() : "veg";
	}

	public java.util.List<Integer> getConstituentItems() {
		return constituentItems;
	}

	public void setConstituentItems(java.util.List<Integer> constituentItems) {
		this.constituentItems = constituentItems;
	}

	public int getMenuId() {
		return menuId;
	}

	public void setMenuId(int menuId) {
		this.menuId = menuId;
	}

	public Restaurant getRestaurant() {
		return restaurant;
	}

	public void setRestaurant(Restaurant restaurant) {
		this.restaurant = restaurant;
	}

	public int getRestaurantId() {
		return restaurant != null ? restaurant.getRestaurantId() : 0;
	}

	public String getMenuName() {
		return menuName;
	}

	public void setMenuName(String menuName) {
		this.menuName = menuName;
	}

	public double getPrice() {
		return price;
	}

	public void setPrice(double price) {
		this.price = price;
	}

	public String getDescription() {
		return description;
	}

	public void setDescription(String description) {
		this.description = description;
	}

	public boolean isAvailable() {
		return isAvailable;
	}

	public void setAvailable(boolean isAvailable) {
		this.isAvailable = isAvailable;
	}

	public String getImagePath() {
		return imagePath;
	}

	public void setImagePath(String imagePath) {
		this.imagePath = imagePath;
	}

	public int getPreparationTime() {
		return preparationTime;
	}

	public void setPreparationTime(int preparationTime) {
		this.preparationTime = preparationTime;
	}

	public int getQuantity() {
		return quantity;
	}

	public void setQuantity(int quantity) {
		this.quantity = quantity;
	}

	public int getServes() {
		return serves;
	}

	public void setServes(int serves) {
		this.serves = serves > 0 ? serves : 1;
	}

	public Date getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(Date createdAt) {
		this.createdAt = createdAt;
	}

	@Override
	public String toString() {
		return "Menu [menuId=" + menuId + ", restaurantId=" + (restaurant != null ? restaurant.getRestaurantId() : null)
				+ ", menuName=" + menuName + ", price=" + price + ", description=" + description + ", isAvailable="
				+ isAvailable + ", imagePath=" + imagePath + ", quantity=" + quantity + ", serves=" + serves + "]";
	}
}
