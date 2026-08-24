-- ===================================================================
-- ZingBite Quantity / Stock Requests Database Schema
-- Records and tracks customer quantity approval requests per restaurant
-- ===================================================================

CREATE TABLE IF NOT EXISTS `stock_requests` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `restaurantId` INT NOT NULL,
    `customerId` INT NOT NULL,
    `customerName` VARCHAR(255) DEFAULT NULL,
    `menuItemId` INT NOT NULL,
    `menuItemName` VARCHAR(255) DEFAULT NULL,
    `requestedQuantity` INT NOT NULL,
    `availableQuantity` INT NOT NULL,
    `additionalQuantity` INT NOT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(6) NOT NULL,
    `updatedAt` DATETIME(6) DEFAULT NULL,
    
    -- Performance Indexes for multi-tenant querying
    INDEX `idx_stock_req_restaurant` (`restaurantId`, `status`),
    INDEX `idx_stock_req_customer` (`customerId`, `status`),
    INDEX `idx_stock_req_menu_item` (`menuItemId`, `status`),
    INDEX `idx_stock_req_created` (`createdAt` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
