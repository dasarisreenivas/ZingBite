/**
 * ZingBite Neumorphic Order Management System
 * Stage configurations, normalization helpers, and exact sample dataset matching reference images.
 */

export const ORDER_STAGES = [
  { key: 'PLACED', label: 'Placed', step: 1 },
  { key: 'ACCEPTED', label: 'Accepted', step: 2 },
  { key: 'PREPARING', label: 'Preparing', step: 3 },
  { key: 'READY_FOR_PICKUP', label: 'Ready For Pickup', step: 4 },
  { key: 'PICKED_UP', label: 'Picked Up', step: 5 },
  { key: 'OUT_FOR_DELIVERY', label: 'Out For Delivery', step: 6 },
  { key: 'DELIVERED', label: 'Delivered', step: 7 }
];

export const DEFAULT_SAMPLE_ORDERS = [
  {
    id: 'ZB-375',
    orderId: '375',
    formattedId: 'ZB-375',
    customer: 'chanti',
    userName: 'chanti',
    phone: '919110772460',
    userPhone: '919110772460',
    address: 'రాజాపురం, అనంతపురం, Andhra Pradesh, 515003, India',
    userAddress: 'రాజాపురం, అనంతపురం, Andhra Pradesh, 515003, India',
    rider: 'Nandha Vardhan',
    riderName: 'Nandha Vardhan',
    amount: 3221.60,
    total: 3221.60,
    formattedAmount: 'Rs 3221.60',
    status: 'DELIVERED',
    orderDate: 'August 23, 2026',
    time: 'August 23, 2026',
    summary: '4 items · 7 delivery stages',
    items: [
      {
        id: 101,
        menuId: 101,
        name: 'Hyderabadi Chicken Biryani (Family Pack)',
        menuName: 'Hyderabadi Chicken Biryani (Family Pack)',
        quantity: 2,
        qty: 2,
        price: 950.00,
        subTotal: 1900.00,
        foodType: 'non-veg'
      },
      {
        id: 102,
        menuId: 102,
        name: 'Paneer Butter Masala',
        menuName: 'Paneer Butter Masala',
        quantity: 2,
        qty: 2,
        price: 380.00,
        subTotal: 760.00,
        foodType: 'veg'
      },
      {
        id: 103,
        menuId: 103,
        name: 'Butter Garlic Naan',
        menuName: 'Butter Garlic Naan',
        quantity: 6,
        qty: 6,
        price: 65.00,
        subTotal: 390.00,
        foodType: 'veg'
      },
      {
        id: 104,
        menuId: 104,
        name: 'Gulab Jamun (2 pcs)',
        menuName: 'Gulab Jamun (2 pcs)',
        quantity: 2,
        qty: 2,
        price: 85.80,
        subTotal: 171.60,
        foodType: 'veg'
      }
    ],
    stages: [
      { key: 'PLACED', name: 'Placed', step: 1, date: 'Aug 23', time: '09:15 AM', completed: true },
      { key: 'ACCEPTED', name: 'Accepted', step: 2, date: 'Aug 23', time: '09:18 AM', completed: true },
      { key: 'PREPARING', name: 'Preparing', step: 3, date: 'Aug 23', time: '09:28 AM', completed: true },
      { key: 'READY_FOR_PICKUP', name: 'Ready For Pickup', step: 4, date: 'Aug 23', time: '10:05 AM', completed: true },
      { key: 'PICKED_UP', name: 'Picked Up', step: 5, date: 'Aug 23', time: '10:15 AM', completed: true },
      { key: 'OUT_FOR_DELIVERY', name: 'Out For Delivery', step: 6, date: 'Aug 23', time: '11:45 AM', completed: true },
      { key: 'DELIVERED', name: 'Delivered', step: 7, date: 'Aug 23', time: '12:45 PM', completed: true }
    ]
  },
  {
    id: 'ZB-376',
    orderId: '376',
    formattedId: 'ZB-376',
    customer: 'Ravi Kumar',
    userName: 'Ravi Kumar',
    phone: '9876543210',
    userPhone: '9876543210',
    address: 'H.No 4-12, Gandhi Nagar, Guntur, Andhra Pradesh, 522002, India',
    userAddress: 'H.No 4-12, Gandhi Nagar, Guntur, Andhra Pradesh, 522002, India',
    rider: 'Arjun Kumar',
    riderName: 'Arjun Kumar',
    amount: 1845.00,
    total: 1845.00,
    formattedAmount: 'Rs 1845.00',
    status: 'DELIVERED',
    orderDate: 'August 23, 2026',
    time: 'August 23, 2026',
    summary: '3 items · 7 delivery stages',
    items: [
      {
        id: 201,
        menuId: 201,
        name: 'Mutton Dum Biryani',
        menuName: 'Mutton Dum Biryani',
        quantity: 3,
        qty: 3,
        price: 480.00,
        subTotal: 1440.00,
        foodType: 'non-veg'
      },
      {
        id: 202,
        menuId: 202,
        name: 'Mirchi Ka Salan',
        menuName: 'Mirchi Ka Salan',
        quantity: 2,
        qty: 2,
        price: 150.00,
        subTotal: 300.00,
        foodType: 'veg'
      },
      {
        id: 203,
        menuId: 203,
        name: 'Thums Up (500ml)',
        menuName: 'Thums Up (500ml)',
        quantity: 3,
        qty: 3,
        price: 35.00,
        subTotal: 105.00,
        foodType: 'veg'
      }
    ],
    stages: [
      { key: 'PLACED', name: 'Placed', step: 1, date: 'Aug 23', time: '01:10 PM', completed: true },
      { key: 'ACCEPTED', name: 'Accepted', step: 2, date: 'Aug 23', time: '01:14 PM', completed: true },
      { key: 'PREPARING', name: 'Preparing', step: 3, date: 'Aug 23', time: '01:25 PM', completed: true },
      { key: 'READY_FOR_PICKUP', name: 'Ready For Pickup', step: 4, date: 'Aug 23', time: '01:40 PM', completed: true },
      { key: 'PICKED_UP', name: 'Picked Up', step: 5, date: 'Aug 23', time: '01:48 PM', completed: true },
      { key: 'OUT_FOR_DELIVERY', name: 'Out For Delivery', step: 6, date: 'Aug 23', time: '02:00 PM', completed: true },
      { key: 'DELIVERED', name: 'Delivered', step: 7, date: 'Aug 23', time: '02:25 PM', completed: true }
    ]
  },
  {
    id: 'ZB-377',
    orderId: '377',
    formattedId: 'ZB-377',
    customer: 'Sneha Reddy',
    userName: 'Sneha Reddy',
    phone: '9440123456',
    userPhone: '9440123456',
    address: 'Plot 88, Jubilee Hills Road No 36, Hyderabad, Telangana, 500033, India',
    userAddress: 'Plot 88, Jubilee Hills Road No 36, Hyderabad, Telangana, 500033, India',
    rider: 'Manoj Kumar',
    riderName: 'Manoj Kumar',
    amount: 2760.40,
    total: 2760.40,
    formattedAmount: 'Rs 2760.40',
    status: 'DELIVERED',
    orderDate: 'August 24, 2026',
    time: 'August 24, 2026',
    summary: '4 items · 7 delivery stages',
    items: [
      {
        id: 301,
        menuId: 301,
        name: 'Chicken Tikka Masala',
        menuName: 'Chicken Tikka Masala',
        quantity: 3,
        qty: 3,
        price: 460.00,
        subTotal: 1380.00,
        foodType: 'non-veg'
      },
      {
        id: 302,
        menuId: 302,
        name: 'Dal Makhani',
        menuName: 'Dal Makhani',
        quantity: 2,
        qty: 2,
        price: 340.00,
        subTotal: 680.00,
        foodType: 'veg'
      },
      {
        id: 303,
        menuId: 303,
        name: 'Tandoori Roti',
        menuName: 'Tandoori Roti',
        quantity: 8,
        qty: 8,
        price: 45.00,
        subTotal: 360.00,
        foodType: 'veg'
      },
      {
        id: 304,
        menuId: 304,
        name: 'Rasmalai (2 pcs)',
        menuName: 'Rasmalai (2 pcs)',
        quantity: 2,
        qty: 2,
        price: 170.20,
        subTotal: 340.40,
        foodType: 'veg'
      }
    ],
    stages: [
      { key: 'PLACED', name: 'Placed', step: 1, date: 'Aug 24', time: '06:45 PM', completed: true },
      { key: 'ACCEPTED', name: 'Accepted', step: 2, date: 'Aug 24', time: '06:50 PM', completed: true },
      { key: 'PREPARING', name: 'Preparing', step: 3, date: 'Aug 24', time: '07:05 PM', completed: true },
      { key: 'READY_FOR_PICKUP', name: 'Ready For Pickup', step: 4, date: 'Aug 24', time: '07:22 PM', completed: true },
      { key: 'PICKED_UP', name: 'Picked Up', step: 5, date: 'Aug 24', time: '07:30 PM', completed: true },
      { key: 'OUT_FOR_DELIVERY', name: 'Out For Delivery', step: 6, date: 'Aug 24', time: '07:45 PM', completed: true },
      { key: 'DELIVERED', name: 'Delivered', step: 7, date: 'Aug 24', time: '08:10 PM', completed: true }
    ]
  },
  {
    id: 'ZB-378',
    orderId: '378',
    formattedId: 'ZB-378',
    customer: 'Kiran',
    userName: 'Kiran',
    phone: '9347218456',
    userPhone: '9347218456',
    address: 'MG Road, Vijayawada, Andhra Pradesh, 520010, India',
    userAddress: 'MG Road, Vijayawada, Andhra Pradesh, 520010, India',
    rider: 'Suresh',
    riderName: 'Suresh',
    amount: 1299.00,
    total: 1299.00,
    formattedAmount: 'Rs 1299.00',
    status: 'DELIVERED',
    orderDate: 'August 25, 2026',
    time: 'August 25, 2026',
    summary: '3 items · 7 delivery stages',
    items: [
      {
        id: 401,
        menuId: 401,
        name: 'Crispy Veg Burger Meal',
        menuName: 'Crispy Veg Burger Meal',
        quantity: 2,
        qty: 2,
        price: 349.00,
        subTotal: 698.00,
        foodType: 'veg'
      },
      {
        id: 402,
        menuId: 402,
        name: 'Loaded Peri Peri Fries',
        menuName: 'Loaded Peri Peri Fries',
        quantity: 2,
        qty: 2,
        price: 199.00,
        subTotal: 398.00,
        foodType: 'veg'
      },
      {
        id: 403,
        menuId: 403,
        name: 'Chocolate Lava Cake',
        menuName: 'Chocolate Lava Cake',
        quantity: 1,
        qty: 1,
        price: 203.00,
        subTotal: 203.00,
        foodType: 'veg'
      }
    ],
    stages: [
      { key: 'PLACED', name: 'Placed', step: 1, date: 'Aug 25', time: '07:20 PM', completed: true },
      { key: 'ACCEPTED', name: 'Accepted', step: 2, date: 'Aug 25', time: '07:23 PM', completed: true },
      { key: 'PREPARING', name: 'Preparing', step: 3, date: 'Aug 25', time: '07:32 PM', completed: true },
      { key: 'READY_FOR_PICKUP', name: 'Ready For Pickup', step: 4, date: 'Aug 25', time: '07:46 PM', completed: true },
      { key: 'PICKED_UP', name: 'Picked Up', step: 5, date: 'Aug 25', time: '07:52 PM', completed: true },
      { key: 'OUT_FOR_DELIVERY', name: 'Out For Delivery', step: 6, date: 'Aug 25', time: '08:00 PM', completed: true },
      { key: 'DELIVERED', name: 'Delivered', step: 7, date: 'Aug 25', time: '08:22 PM', completed: true }
    ]
  },
  {
    id: 'ZB-376-2',
    orderId: '376-2',
    formattedId: 'ZB-376',
    customer: 'Ravi Kumar',
    userName: 'Ravi Kumar',
    phone: '9876543210',
    userPhone: '9876543210',
    address: 'H.No 4-12, Gandhi Nagar, Guntur, Andhra Pradesh, 522002, India',
    userAddress: 'H.No 4-12, Gandhi Nagar, Guntur, Andhra Pradesh, 522002, India',
    rider: 'Arjun Kumar',
    riderName: 'Arjun Kumar',
    amount: 1845.00,
    total: 1845.00,
    formattedAmount: 'Rs 1845.00',
    status: 'DELIVERED',
    orderDate: 'August 25, 2026',
    time: 'August 25, 2026',
    summary: '3 items · 7 delivery stages',
    items: [
      {
        id: 201,
        menuId: 201,
        name: 'Mutton Dum Biryani',
        menuName: 'Mutton Dum Biryani',
        quantity: 3,
        qty: 3,
        price: 480.00,
        subTotal: 1440.00,
        foodType: 'non-veg'
      },
      {
        id: 202,
        menuId: 202,
        name: 'Mirchi Ka Salan',
        menuName: 'Mirchi Ka Salan',
        quantity: 2,
        qty: 2,
        price: 150.00,
        subTotal: 300.00,
        foodType: 'veg'
      },
      {
        id: 203,
        menuId: 203,
        name: 'Thums Up (500ml)',
        menuName: 'Thums Up (500ml)',
        quantity: 3,
        qty: 3,
        price: 35.00,
        subTotal: 105.00,
        foodType: 'veg'
      }
    ],
    stages: [
      { key: 'PLACED', name: 'Placed', step: 1, date: 'Aug 25', time: '01:10 PM', completed: true },
      { key: 'ACCEPTED', name: 'Accepted', step: 2, date: 'Aug 25', time: '01:14 PM', completed: true },
      { key: 'PREPARING', name: 'Preparing', step: 3, date: 'Aug 25', time: '01:25 PM', completed: true },
      { key: 'READY_FOR_PICKUP', name: 'Ready For Pickup', step: 4, date: 'Aug 25', time: '01:40 PM', completed: true },
      { key: 'PICKED_UP', name: 'Picked Up', step: 5, date: 'Aug 25', time: '01:48 PM', completed: true },
      { key: 'OUT_FOR_DELIVERY', name: 'Out For Delivery', step: 6, date: 'Aug 25', time: '02:00 PM', completed: true },
      { key: 'DELIVERED', name: 'Delivered', step: 7, date: 'Aug 25', time: '02:25 PM', completed: true }
    ]
  },
  {
    id: 'ZB-377-2',
    orderId: '377-2',
    formattedId: 'ZB-377',
    customer: 'Sneha Reddy',
    userName: 'Sneha Reddy',
    phone: '9440123456',
    userPhone: '9440123456',
    address: 'Plot 88, Jubilee Hills Road No 36, Hyderabad, Telangana, 500033, India',
    userAddress: 'Plot 88, Jubilee Hills Road No 36, Hyderabad, Telangana, 500033, India',
    rider: 'Manoj Kumar',
    riderName: 'Manoj Kumar',
    amount: 2760.40,
    total: 2760.40,
    formattedAmount: 'Rs 2760.40',
    status: 'DELIVERED',
    orderDate: 'August 25, 2026',
    time: 'August 25, 2026',
    summary: '4 items · 7 delivery stages',
    items: [
      {
        id: 301,
        menuId: 301,
        name: 'Chicken Tikka Masala',
        menuName: 'Chicken Tikka Masala',
        quantity: 3,
        qty: 3,
        price: 460.00,
        subTotal: 1380.00,
        foodType: 'non-veg'
      },
      {
        id: 302,
        menuId: 302,
        name: 'Dal Makhani',
        menuName: 'Dal Makhani',
        quantity: 2,
        qty: 2,
        price: 340.00,
        subTotal: 680.00,
        foodType: 'veg'
      },
      {
        id: 303,
        menuId: 303,
        name: 'Tandoori Roti',
        menuName: 'Tandoori Roti',
        quantity: 8,
        qty: 8,
        price: 45.00,
        subTotal: 360.00,
        foodType: 'veg'
      },
      {
        id: 304,
        menuId: 304,
        name: 'Rasmalai (2 pcs)',
        menuName: 'Rasmalai (2 pcs)',
        quantity: 2,
        qty: 2,
        price: 170.20,
        subTotal: 340.40,
        foodType: 'veg'
      }
    ],
    stages: [
      { key: 'PLACED', name: 'Placed', step: 1, date: 'Aug 25', time: '06:45 PM', completed: true },
      { key: 'ACCEPTED', name: 'Accepted', step: 2, date: 'Aug 25', time: '06:50 PM', completed: true },
      { key: 'PREPARING', name: 'Preparing', step: 3, date: 'Aug 25', time: '07:05 PM', completed: true },
      { key: 'READY_FOR_PICKUP', name: 'Ready For Pickup', step: 4, date: 'Aug 25', time: '07:22 PM', completed: true },
      { key: 'PICKED_UP', name: 'Picked Up', step: 5, date: 'Aug 25', time: '07:30 PM', completed: true },
      { key: 'OUT_FOR_DELIVERY', name: 'Out For Delivery', step: 6, date: 'Aug 25', time: '07:45 PM', completed: true },
      { key: 'DELIVERED', name: 'Delivered', step: 7, date: 'Aug 25', time: '08:10 PM', completed: true }
    ]
  }
];

export const normalizeOrderStatus = (status) => {
  if (!status) return 'PLACED';
  const clean = String(status).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (clean === 'WAITING_TO_DISPATCH') return 'READY_FOR_PICKUP';
  return clean;
};

export const getStageIndex = (status) => {
  const norm = normalizeOrderStatus(status);
  const idx = ORDER_STAGES.findIndex(s => s.key === norm);
  return idx >= 0 ? idx : 0;
};

export const getNextAction = (status) => {
  switch (normalizeOrderStatus(status)) {
    case 'PLACED':
      return { label: 'Accept', nextStatus: 'ACCEPTED' };
    case 'ACCEPTED':
      return { label: 'Start Cooking', nextStatus: 'PREPARING' };
    case 'PREPARING':
      return { label: 'Mark Ready', nextStatus: 'READY_FOR_PICKUP' };
    default:
      return null;
  }
};

export const normalizeOrder = (rawOrder, index = 0) => {
  if (!rawOrder) return null;

  const orderId = String(rawOrder.orderId || rawOrder.id || index);
  const formattedId = rawOrder.formattedId || (orderId.startsWith('ZB-') ? orderId : `ZB-${orderId}`);
  const status = normalizeOrderStatus(rawOrder.status || 'PLACED');
  const currentStageIndex = getStageIndex(status);

  const customer = rawOrder.userName || rawOrder.customerName || rawOrder.customer || 'Customer';
  const phone = rawOrder.userPhone || rawOrder.phone || '';
  const address = rawOrder.userAddress || rawOrder.address || 'Address not provided';
  const rider = rawOrder.riderName || rawOrder.rider || 'Awaiting match';
  const amount = Number(rawOrder.total ?? rawOrder.amount ?? 0);
  const formattedAmount = `Rs ${amount.toFixed(2)}`;
  const orderDate = rawOrder.orderDate || rawOrder.time || (
    rawOrder.createdAt
      ? new Date(rawOrder.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : ''
  );

  const rawItems = Array.isArray(rawOrder.items)
    ? rawOrder.items
    : Array.isArray(rawOrder.orderItems)
      ? rawOrder.orderItems
      : [];

  const items = rawItems.map((it, iIdx) => {
    const qty = Number(it.quantity ?? it.qty ?? 1);
    const validQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    const name = it.name || it.menuName || it.itemName || `Item #${iIdx + 1}`;
    const price = Number(it.price ?? (it.subTotal ? it.subTotal / validQty : 0));
    const subTotal = Number(it.subTotal ?? (price * validQty));
    const foodType = String(it.foodType || it.dietType || 'veg').toLowerCase();

    return {
      id: it.id || it.menuId || it.orderItemId || `item-${iIdx}`,
      menuId: it.menuId || it.id,
      name,
      menuName: name,
      quantity: validQty,
      qty: validQty,
      price,
      formattedPrice: `Rs ${price.toFixed(2)}`,
      subTotal,
      formattedSubTotal: `Rs ${subTotal.toFixed(2)}`,
      imagePath: it.imagePath || null,
      foodType
    };
  });

  const totalItemCount = items.reduce((sum, it) => sum + it.quantity, 0);

  // Build 7 stage timestamps and completed flags dynamically
  const stages = ORDER_STAGES.map((stage, sIdx) => {
    const isCompleted = sIdx <= currentStageIndex;
    const isCurrent = sIdx === currentStageIndex;
    const recordedStage = Array.isArray(rawOrder.stages)
      ? rawOrder.stages.find(s => s.key === stage.key)
      : null;

    const stageDate = recordedStage?.date || (isCompleted ? (rawOrder.date || rawOrder.orderDate || '') : '');
    const stageTime = recordedStage?.time || (
      isCompleted
        ? (rawOrder.stageTimes?.[stage.key] || (isCurrent ? (rawOrder.time || 'In Progress') : 'Completed'))
        : '—'
    );

    return {
      key: stage.key,
      name: stage.label,
      step: stage.step,
      date: stageDate,
      time: stageTime,
      completed: isCompleted,
      isCurrent
    };
  });

  const nextAction = rawOrder.nextAction || getNextAction(status);

  return {
    id: formattedId,
    orderId,
    customer,
    phone,
    address,
    rider,
    amount,
    formattedAmount,
    status,
    orderDate,
    summary: rawOrder.summary || (
      items.length > 0
        ? `${items.length} ${items.length === 1 ? 'item' : 'items'} · 7 delivery stages`
        : '7 delivery stages'
    ),
    items,
    totalItemCount,
    stages,
    nextAction,
    rawOrder: { ...rawOrder, nextAction, items }
  };
};
