import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import NeumorphicOrderCard from './NeumorphicOrderCard';
import OrderList from './OrderList';
import CustomerInfoGrid from './CustomerInfoGrid';
import OrderItemsGrid from './OrderItemsGrid';
import OrderStatusTimeline from './OrderStatusTimeline';
import { DEFAULT_SAMPLE_ORDERS } from './sampleOrdersData';
import { ThemeProvider } from '../../context/ThemeContext';

describe('NeumorphicOrderCard & Order Management System', () => {
  it('renders a collapsed order header with order ID, solid status badge, summary, and amount', () => {
    const order = DEFAULT_SAMPLE_ORDERS[0];
    render(
      <NeumorphicOrderCard
        order={order}
        isExpanded={false}
      />
    );

    expect(screen.getByText('ZB-375')).toBeInTheDocument();
    expect(screen.getByText('DELIVERED')).toBeInTheDocument();
    expect(screen.getByText('4 items · 7 delivery stages')).toBeInTheDocument();
    expect(screen.getByText('Rs 3221.60')).toBeInTheDocument();

    // Body should not be rendered when collapsed
    expect(screen.queryByText('రాజాపురం, అనంతపురం, Andhra Pradesh, 515003, India')).not.toBeInTheDocument();
  });

  it('renders full expanded content including CustomerInfoGrid, OrderItemsGrid, 7-stage timeline, and solid Chat button', () => {
    const order = DEFAULT_SAMPLE_ORDERS[0];
    const onChat = vi.fn();

    render(
      <NeumorphicOrderCard
        order={order}
        isExpanded={true}
        onChat={onChat}
      />
    );

    // Customer details
    expect(screen.getByText('chanti')).toBeInTheDocument();
    expect(screen.getByText('919110772460')).toBeInTheDocument();
    expect(screen.getByText(/రాజాపురం/)).toBeInTheDocument();
    expect(screen.getByText('Nandha Vardhan')).toBeInTheDocument();

    // Ordered food items
    expect(screen.getByText('ORDERED ITEMS')).toBeInTheDocument();
    expect(screen.getByText('Hyderabadi Chicken Biryani (Family Pack)')).toBeInTheDocument();
    expect(screen.getByText('Paneer Butter Masala')).toBeInTheDocument();
    expect(screen.getByText('Butter Garlic Naan')).toBeInTheDocument();
    expect(screen.getByText('Gulab Jamun (2 pcs)')).toBeInTheDocument();
    expect(screen.getByText('Rs 1900.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 760.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 390.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 171.60')).toBeInTheDocument();

    // 7 delivery stages
    expect(screen.getByText('Placed')).toBeInTheDocument();
    expect(screen.getByText('Accepted')).toBeInTheDocument();
    expect(screen.getByText('Preparing')).toBeInTheDocument();
    expect(screen.getByText('Ready For Pickup')).toBeInTheDocument();
    expect(screen.getByText('Picked Up')).toBeInTheDocument();
    expect(screen.getByText('Out For Delivery')).toBeInTheDocument();
    expect(screen.getByText('Delivered')).toBeInTheDocument();

    // Footer
    expect(screen.getByText(/Ordered August 23, 2026/i)).toBeInTheDocument();
    const chatBtn = screen.getByRole('button', { name: /Chat with support for order ZB-375/i });
    expect(chatBtn).toBeInTheDocument();

    fireEvent.click(chatBtn);
    expect(onChat).toHaveBeenCalled();
  });

  it('CustomerInfoGrid renders 4-column fields with clickable phone link', () => {
    render(
      <CustomerInfoGrid
        customer="Ravi Kumar"
        phone="9876543210"
        address="12 Market Road, Bengaluru"
        rider="Arjun Kumar"
      />
    );

    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    const phoneLink = screen.getByRole('link', { name: /Call customer at 9876543210/i });
    expect(phoneLink).toHaveAttribute('href', 'tel:9876543210');
    expect(screen.getByText('12 Market Road, Bengaluru')).toBeInTheDocument();
    expect(screen.getByText('Arjun Kumar')).toBeInTheDocument();
  });

  it('OrderStatusTimeline renders all 7 stages with step numbers and completion states', () => {
    const { container } = render(
      <OrderStatusTimeline stages={DEFAULT_SAMPLE_ORDERS[0].stages} currentStatus="DELIVERED" />
    );

    const cards = container.querySelectorAll('.zb-status-card');
    expect(cards.length).toBe(7);

    // Delivered card has is-delivered-stage class
    const deliveredCard = container.querySelector('.is-delivered-stage');
    expect(deliveredCard).toBeInTheDocument();
    expect(deliveredCard).toHaveClass('zb-stage-7');
  });

  it('OrderList renders multiple independent order cards', () => {
    render(
      <ThemeProvider>
        <OrderList orders={DEFAULT_SAMPLE_ORDERS} />
      </ThemeProvider>
    );

    // Verify distinct order IDs
    expect(screen.getAllByText('ZB-375').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ZB-376').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ZB-377').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ZB-378').length).toBeGreaterThanOrEqual(1);

    // First card is expanded by default
    expect(screen.getByText('chanti')).toBeInTheDocument();
    expect(screen.getByText('Nandha Vardhan')).toBeInTheDocument();
  });

  it('OrderList supports searching by order id or customer name', () => {
    render(
      <ThemeProvider>
        <OrderList orders={DEFAULT_SAMPLE_ORDERS} />
      </ThemeProvider>
    );

    const searchInput = screen.getByLabelText('Search orders');
    fireEvent.change(searchInput, { target: { value: 'ZB-378' } });

    expect(screen.getByText('ZB-378')).toBeInTheDocument();
    expect(screen.queryByText('ZB-375')).not.toBeInTheDocument();
  });

  it('OrderList supports bulk expand and collapse', () => {
    render(
      <ThemeProvider>
        <OrderList orders={DEFAULT_SAMPLE_ORDERS} />
      </ThemeProvider>
    );

    // Click collapse all
    const collapseBtn = screen.getByRole('button', { name: 'Collapse All' });
    fireEvent.click(collapseBtn);

    // Customer details should be hidden
    expect(screen.queryByText('Nandha Vardhan')).not.toBeInTheDocument();

    // Click expand all
    const expandBtn = screen.getByRole('button', { name: 'Expand All' });
    fireEvent.click(expandBtn);

    // Customer details should be visible again
    expect(screen.getByText('Nandha Vardhan')).toBeInTheDocument();
    expect(screen.getAllByText('Arjun Kumar').length).toBeGreaterThanOrEqual(1);
  });

  it('OrderList renders live orders from backend API correctly', () => {
    const realOrdersFromApi = [
      {
        orderId: 901,
        userName: 'Pooja Sharma',
        userPhone: '9888877777',
        userAddress: 'Flat 402, Green Valley Apartments, Hyderabad',
        riderName: 'Vikram Singh',
        total: 850.50,
        status: 'PREPARING',
        time: 'Today, 02:15 PM'
      }
    ];

    render(
      <ThemeProvider>
        <OrderList orders={realOrdersFromApi} />
      </ThemeProvider>
    );

    expect(screen.getAllByText('ZB-901').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('PREPARING').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Rs 850.50').length).toBeGreaterThanOrEqual(1);
  });

  it('OrderItemsGrid renders items with quantities, prices, and line totals', () => {
    const testItems = [
      {
        id: 501,
        name: 'Butter Chicken',
        quantity: 2,
        price: 420.00,
        subTotal: 840.00,
        foodType: 'non-veg'
      },
      {
        id: 502,
        name: 'Garlic Roti',
        quantity: 4,
        price: 40.00,
        subTotal: 160.00,
        foodType: 'veg'
      }
    ];

    render(<OrderItemsGrid items={testItems} />);

    expect(screen.getByText('ORDERED ITEMS')).toBeInTheDocument();
    expect(screen.getByText('2 dishes (6 portions)')).toBeInTheDocument();
    expect(screen.getByText('Butter Chicken')).toBeInTheDocument();
    expect(screen.getByText('x 2')).toBeInTheDocument();
    expect(screen.getByText('@ Rs 420.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 840.00')).toBeInTheDocument();

    expect(screen.getByText('Garlic Roti')).toBeInTheDocument();
    expect(screen.getByText('x 4')).toBeInTheDocument();
    expect(screen.getByText('@ Rs 40.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 160.00')).toBeInTheDocument();

    expect(screen.getByText('Rs 1000.00')).toBeInTheDocument();
  });

  it('OrderItemsGrid displays empty fallback when items array is empty', () => {
    render(<OrderItemsGrid items={[]} />);
    expect(screen.getByText('ORDERED ITEMS')).toBeInTheDocument();
    expect(screen.getByText('0 items')).toBeInTheDocument();
    expect(screen.getByText('No item breakdown available for this order.')).toBeInTheDocument();
  });

  it('renders live orders with backend items in NeumorphicOrderCard', () => {
    const liveOrder = {
      orderId: 999,
      formattedId: 'ZB-999',
      userName: 'Sita Raman',
      userPhone: '9123456780',
      userAddress: 'Jubilee Hills, Hyderabad',
      riderName: 'Kalyan',
      total: 650.00,
      status: 'PREPARING',
      time: 'Today, 03:00 PM',
      items: [
        {
          id: 601,
          name: 'Special Chicken Biryani',
          quantity: 1,
          price: 450.00,
          subTotal: 450.00,
          foodType: 'non-veg'
        },
        {
          id: 602,
          name: 'Mango Lassi',
          quantity: 2,
          price: 100.00,
          subTotal: 200.00,
          foodType: 'veg'
        }
      ]
    };

    render(<NeumorphicOrderCard order={liveOrder} isExpanded={true} />);

    expect(screen.getAllByText('ZB-999').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Special Chicken Biryani')).toBeInTheDocument();
    expect(screen.getByText('Mango Lassi')).toBeInTheDocument();
    expect(screen.getByText('Rs 450.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 200.00')).toBeInTheDocument();
    expect(screen.getAllByText('Rs 650.00').length).toBeGreaterThanOrEqual(1);
  });

  it('OrderReceiptScroll renders the exact sample data matching the reference image', () => {
    const { container } = render(<OrderItemsGrid preview={true} />);

    // Header & Badge
    expect(screen.getByText('ORDERED ITEMS')).toBeInTheDocument();
    expect(screen.getByText('4 dishes (4 portions)')).toBeInTheDocument();

    // Subtotal section
    expect(screen.getByText('SUBTOTAL')).toBeInTheDocument();
    expect(screen.getByText('Rs 2495.00')).toBeInTheDocument();

    // 4 Sample Dishes
    expect(screen.getByText('Mutton Bonanza')).toBeInTheDocument();
    expect(screen.getByText('Mutton Rogan Josh')).toBeInTheDocument();
    expect(screen.getByText('Mutton Keema Matar')).toBeInTheDocument();
    expect(screen.getByText('Mutton Galouti Kebab')).toBeInTheDocument();

    // Unit prices
    expect(screen.getByText('@ Rs 999.00')).toBeInTheDocument();
    expect(screen.getByText('@ Rs 497.00')).toBeInTheDocument();
    expect(screen.getByText('@ Rs 400.00')).toBeInTheDocument();
    expect(screen.getByText('@ Rs 599.00')).toBeInTheDocument();

    // Right-aligned item totals: first item Rs 999.00 (is-red), others Rs 0.00 (is-white)
    const redTotal = container.querySelector('.zb-ncard-item-total.is-red');
    expect(redTotal).toBeInTheDocument();
    expect(redTotal?.textContent).toContain('Rs 999.00');

    const whiteTotals = container.querySelectorAll('.zb-ncard-item-total.is-white');
    expect(whiteTotals.length).toBe(3);
    whiteTotals.forEach(wt => {
      expect(wt.textContent).toContain('Rs 0.00');
    });

    // Thank you section
    expect(screen.getByText('THANK YOU!')).toBeInTheDocument();
    expect(screen.getByText('We hope to serve you again.')).toBeInTheDocument();

    // Neumorphic card container & no opening/closing animation buttons
    expect(container.querySelector('.zb-neumorphic-items-card')).toBeInTheDocument();
    expect(screen.queryByText('Roll Up Bill')).not.toBeInTheDocument();
    expect(screen.queryByText('Unroll Bill')).not.toBeInTheDocument();
  });

  it('NeumorphicOrderCard renders neumorphic card beside the total cost amount without open/close animations', () => {
    const order = DEFAULT_SAMPLE_ORDERS[0];
    const { container } = render(<NeumorphicOrderCard order={order} isExpanded={true} />);

    // Check split layout container with neumorphic card on the left beside total cost on the right
    const splitLayout = container.querySelector('.zb-order-split-layout');
    expect(splitLayout).toBeInTheDocument();

    const splitLeft = container.querySelector('.zb-order-split-left');
    const splitRight = container.querySelector('.zb-order-split-right');
    expect(splitLeft).toBeInTheDocument();
    expect(splitRight).toBeInTheDocument();
    expect(splitLayout?.firstElementChild).toBe(splitLeft);
    expect(splitLayout?.lastElementChild).toBe(splitRight);

    // Total cost amount is inside splitRight beside the neumorphic card
    const amountInRight = splitRight?.querySelector('.zb-inner-amount');
    expect(amountInRight).toBeInTheDocument();
    expect(amountInRight?.textContent).toContain('Rs 3221.60');

    // Neumorphic items card is rendered without animation toggles
    const cardContainer = container.querySelector('.zb-neumorphic-items-card');
    expect(cardContainer).toBeInTheDocument();
    expect(screen.queryByText('Roll Up Bill')).not.toBeInTheDocument();
    expect(screen.queryByText('Unroll Bill')).not.toBeInTheDocument();

    // Verify customer info and timeline in splitRight
    expect(screen.getByText('chanti')).toBeInTheDocument();
    expect(screen.getByText('Delivered')).toBeInTheDocument();
  });

  it('OrderReceiptScroll provides internal scrolling when an order contains many items to avoid page stretching', () => {
    const manyItems = Array.from({ length: 8 }, (_, i) => ({
      id: `dish-${i + 1}`,
      name: `Special Delicacy #${i + 1}`,
      quantity: 1,
      price: 250 + i * 20,
      subTotal: 250 + i * 20
    }));

    const { container } = render(<OrderItemsGrid items={manyItems} />);

    // Renders all 8 items inside the internally scrollable container
    const itemsList = container.querySelector('.zb-ncard-items-list');
    expect(itemsList).toBeInTheDocument();
    expect(itemsList?.querySelectorAll('.zb-ncard-item-block').length).toBe(8);

    // Scroll hint is rendered for orders with more than 4 items
    expect(screen.getByText(/Scroll inside for more items \(8 total\)/i)).toBeInTheDocument();
  });

  it('NeumorphicOrderCard maintains uniform same card size structure for orders with 1 item and orders with multiple items', () => {
    const singleItemOrder = {
      ...DEFAULT_SAMPLE_ORDERS[0],
      id: 'ZB-999',
      orderId: '999',
      items: [
        { id: 99, name: 'Biryani Special', quantity: 1, price: 450, subTotal: 450 }
      ]
    };

    const { container } = render(<NeumorphicOrderCard order={singleItemOrder} isExpanded={true} />);

    // Items card on the left has uniform container class
    const itemsCard = container.querySelector('.zb-neumorphic-items-card');
    expect(itemsCard).toBeInTheDocument();

    // Details card on the right has uniform container class
    const detailsCard = container.querySelector('.zb-order-split-right');
    expect(detailsCard).toBeInTheDocument();

    // Both cards exist within the split layout
    const splitLayout = container.querySelector('.zb-order-split-layout');
    expect(splitLayout).toBeInTheDocument();
    expect(splitLayout?.contains(itemsCard)).toBe(true);
    expect(splitLayout?.contains(detailsCard)).toBe(true);
  });

  it('OrderList uses strictly database orders and displays empty state without falling back to sample data', () => {
    // When database returns empty orders array
    render(
      <ThemeProvider>
        <OrderList orders={[]} />
      </ThemeProvider>
    );

    // Shows real empty state
    expect(screen.getByText('No customer orders yet')).toBeInTheDocument();
    expect(screen.getByText(/Customer orders placed for this restaurant will appear here dynamically from the database/i)).toBeInTheDocument();

    // Does NOT render fake sample orders
    expect(screen.queryByText('ZB-375')).not.toBeInTheDocument();
    expect(screen.queryByText('Mutton Bonanza')).not.toBeInTheDocument();
    expect(screen.queryByText('chanti')).not.toBeInTheDocument();
  });
});
