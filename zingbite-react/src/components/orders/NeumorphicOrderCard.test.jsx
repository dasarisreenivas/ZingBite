import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import NeumorphicOrderCard from './NeumorphicOrderCard';
import OrderList from './OrderList';
import CustomerInfoGrid from './CustomerInfoGrid';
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
    expect(screen.getByText('7 delivery stages')).toBeInTheDocument();
    expect(screen.getByText('Rs 3221.60')).toBeInTheDocument();

    // Body should not be rendered when collapsed
    expect(screen.queryByText('రాజాపురం, అనంతపురం, Andhra Pradesh, 515003, India')).not.toBeInTheDocument();
  });

  it('renders full expanded content including CustomerInfoGrid, 7-stage timeline, and solid Chat button', () => {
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

    expect(screen.getByText('ZB-901')).toBeInTheDocument();
    expect(screen.getByText('PREPARING')).toBeInTheDocument();
    expect(screen.getByText('Rs 850.50')).toBeInTheDocument();
  });
});
