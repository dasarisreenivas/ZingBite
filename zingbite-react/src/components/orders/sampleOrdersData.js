/**
 * ZingBite Neumorphic Order Management System
 * Stage configurations, normalization helpers, and exact sample dataset matching reference images.
 */

export const ORDER_STAGES = [
  { key: 'PLACED', label: 'Placed', step: 1, defaultDate: 'Aug 23', defaultTime: '09:15 AM' },
  { key: 'ACCEPTED', label: 'Accepted', step: 2, defaultDate: 'Aug 23', defaultTime: '09:18 AM' },
  { key: 'PREPARING', label: 'Preparing', step: 3, defaultDate: 'Aug 23', defaultTime: '09:28 AM' },
  { key: 'READY_FOR_PICKUP', label: 'Ready For Pickup', step: 4, defaultDate: 'Aug 23', defaultTime: '10:05 AM' },
  { key: 'PICKED_UP', label: 'Picked Up', step: 5, defaultDate: 'Aug 23', defaultTime: '10:15 AM' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out For Delivery', step: 6, defaultDate: 'Aug 23', defaultTime: '11:45 AM' },
  { key: 'DELIVERED', label: 'Delivered', step: 7, defaultDate: 'Aug 23', defaultTime: '12:45 PM' }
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
    summary: '7 delivery stages',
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
    summary: '7 delivery stages',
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
    summary: '7 delivery stages',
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
    summary: '7 delivery stages',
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
    summary: '7 delivery stages',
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
    summary: '7 delivery stages',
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
  const orderDate = rawOrder.time || rawOrder.orderDate || rawOrder.createdAt || 'August 23, 2026';

  // Build 7 stage timestamps and completed flags
  const stages = ORDER_STAGES.map((stage, sIdx) => {
    const isCompleted = sIdx <= currentStageIndex;
    const isCurrent = sIdx === currentStageIndex;
    return {
      key: stage.key,
      name: stage.label,
      step: stage.step,
      date: stage.defaultDate || 'Aug 23',
      time: isCompleted ? (rawOrder.stageTimes?.[stage.key] || stage.defaultTime) : '—',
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
    summary: rawOrder.summary || '7 delivery stages',
    stages,
    nextAction,
    rawOrder: { ...rawOrder, nextAction }
  };
};
