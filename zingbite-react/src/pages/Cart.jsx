import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useCart } from '../context/CartContext';
import { AuthContext } from '../context/AuthContext';
import {
  AlertCircle,
  ArrowRight,
  BadgePercent,
  ChevronRight,
  CreditCard,
  Percent,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Users,
  UtensilsCrossed
} from 'lucide-react';
import { QuantityStepper } from '../components/ui';
import useSSE from '../hooks/useSSE';

const DEFAULT_DISH_IMAGE = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=1200&auto=format&fit=crop';
const EMPTY_CART_IMAGE = 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?q=80&w=1200&auto=format&fit=crop';
const SUBTOTAL_MARKER = 299;

const QUICK_COUPONS = [
  { code: 'ZING50', title: 'ZING50', meta: '50% off up to Rs. 150' },
  { code: 'FREEDEL', title: 'FREEDEL', meta: 'Delivery fee waived' },
  { code: 'WELCOME20', title: 'WELCOME20', meta: 'Flat Rs. 20 off' }
];

const formatMoney = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
};

const getCartItems = (cart) => {
  if (!cart?.items) return [];
  return Array.isArray(cart.items) ? cart.items : Object.values(cart.items);
};

const getItemId = (item) => item.itemId ?? item.menuId ?? item.id;
const getItemName = (item) => item.itemName || item.menuName || item.name || 'Menu item';
const getItemImage = (item) => item.imagePath || item.imageUrl || item.itemImage || item.thumbnail || DEFAULT_DISH_IMAGE;

const cartStyles = `
  .cart-redesign-page {
    width: min(1180px, calc(100% - 40px));
    margin: 22px auto 52px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .cart-empty-page {
    width: min(1040px, calc(100% - 40px));
    margin: 34px auto 64px;
    display: grid;
    grid-template-columns: minmax(0, 0.94fr) minmax(280px, 1.06fr);
    min-height: 520px;
    border: 1px solid var(--card-border);
    border-radius: 8px;
    background: var(--surface-card);
    box-shadow: var(--card-shadow);
    overflow: hidden;
  }

  .cart-empty-visual {
    min-height: 360px;
    position: relative;
    background: #161114;
  }

  .cart-empty-visual img {
    width: 100%;
    height: 100%;
    min-height: 360px;
    object-fit: cover;
    display: block;
    opacity: 0.9;
  }

  .cart-empty-copy {
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 44px;
  }

  .cart-empty-icon,
  .cart-panel-icon,
  .cart-summary-icon {
    width: 42px;
    height: 42px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--brand-red);
    background: rgba(247, 55, 79, 0.08);
    border: 1px solid rgba(247, 55, 79, 0.16);
    flex: 0 0 auto;
  }

  .cart-empty-copy h1 {
    margin: 18px 0 10px;
    font-size: 2.1rem;
    line-height: 1.05;
    color: var(--text-primary);
  }

  .cart-empty-copy p {
    color: var(--text-secondary);
    font-size: 1rem;
    line-height: 1.65;
    max-width: 480px;
    margin: 0 0 26px;
  }

  .cart-primary-link,
  .cart-secondary-link,
  .cart-clear-btn,
  .cart-coupon-apply,
  .cart-coupon-chip,
  .cart-ai-action,
  .cart-remove-btn,
  .cart-checkout-btn {
    min-height: 40px;
    border-radius: 8px;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-weight: 800;
    font-size: 0.9rem;
    line-height: 1;
    cursor: pointer;
    text-decoration: none;
    white-space: nowrap;
  }

  .cart-primary-link {
    width: fit-content;
    padding: 0 18px;
    color: #fff;
    background: var(--brand-red);
    box-shadow: 0 14px 28px rgba(247, 55, 79, 0.22);
  }

  .cart-primary-link:hover,
  .cart-ai-action:hover,
  .cart-coupon-apply:hover {
    color: #fff;
    background: var(--brand-red-hover);
    transform: translateY(-2px);
  }

  .cart-hero-band {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 330px;
    align-items: stretch;
    gap: 18px;
    padding: 24px;
    border: 1px solid var(--card-border);
    border-radius: 8px;
    background:
      linear-gradient(135deg, rgba(247, 55, 79, 0.1), rgba(96, 178, 70, 0.07)),
      var(--surface-card);
    box-shadow: var(--card-shadow);
  }

  .cart-eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--brand-red);
    font-size: 0.78rem;
    font-weight: 900;
    margin-bottom: 12px;
  }

  .cart-hero-copy h1 {
    margin: 0;
    color: var(--text-primary);
    font-size: 2.05rem;
    line-height: 1.08;
  }

  .cart-hero-copy p {
    margin: 10px 0 20px;
    color: var(--text-secondary);
    max-width: 620px;
    line-height: 1.6;
  }

  .cart-hero-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .cart-secondary-link,
  .cart-clear-btn {
    padding: 0 14px;
    color: var(--text-primary);
    background: var(--bg-card);
    border-color: var(--border-medium);
  }

  .cart-secondary-link:hover,
  .cart-clear-btn:hover {
    color: var(--brand-red);
    border-color: rgba(247, 55, 79, 0.3);
    background: rgba(247, 55, 79, 0.05);
  }

  .cart-clear-btn {
    color: var(--danger);
  }

  .cart-hero-stats {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .cart-stat-tile {
    min-height: 72px;
    padding: 14px;
    border: 1px solid rgba(247, 55, 79, 0.1);
    border-radius: 8px;
    background: var(--bg-card);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .cart-stat-tile span {
    color: var(--text-secondary);
    font-size: 0.82rem;
    font-weight: 700;
  }

  .cart-stat-tile strong {
    color: var(--text-primary);
    font-size: 1.08rem;
    text-align: right;
  }

  .cart-workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: 18px;
    align-items: start;
  }

  .cart-items-panel,
  .cart-summary-panel {
    border: 1px solid var(--card-border);
    border-radius: 8px;
    background: var(--surface-card);
    box-shadow: var(--card-shadow);
  }

  .cart-items-panel {
    overflow: hidden;
  }

  .cart-panel-heading,
  .cart-summary-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 20px;
    border-bottom: 1px solid var(--border-light);
  }

  .cart-panel-title,
  .cart-summary-title {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .cart-panel-title h2,
  .cart-summary-title h2 {
    margin: 0;
    font-size: 1.18rem;
    color: var(--text-primary);
  }

  .cart-panel-title p,
  .cart-summary-title p {
    margin: 2px 0 0;
    color: var(--text-secondary);
    font-size: 0.86rem;
  }

  .cart-item-count {
    padding: 7px 10px;
    border-radius: 8px;
    color: var(--brand-red);
    background: rgba(247, 55, 79, 0.08);
    border: 1px solid rgba(247, 55, 79, 0.14);
    font-size: 0.78rem;
    font-weight: 900;
    white-space: nowrap;
  }

  .cart-ai-strip {
    margin: 18px 20px 0;
    padding: 14px;
    border: 1px solid rgba(247, 55, 79, 0.16);
    border-radius: 8px;
    background: rgba(247, 55, 79, 0.06);
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    color: var(--text-primary);
  }

  .cart-ai-strip svg {
    color: var(--brand-red);
  }

  .cart-ai-strip p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 0.88rem;
    line-height: 1.45;
  }

  .cart-ai-action,
  .cart-coupon-apply {
    padding: 0 14px;
    color: #fff;
    background: var(--brand-red);
    box-shadow: 0 10px 20px rgba(247, 55, 79, 0.18);
  }

  .cart-items-list {
    padding: 2px 20px 6px;
  }

  .cart-line-item {
    display: grid;
    grid-template-columns: 104px minmax(0, 1fr) minmax(96px, auto);
    gap: 16px;
    align-items: center;
    padding: 18px 0;
    border-bottom: 1px solid var(--border-light);
  }

  .cart-line-item:last-child {
    border-bottom: 0;
  }

  .cart-item-media {
    width: 104px;
    aspect-ratio: 1;
    border-radius: 8px;
    overflow: hidden;
    background: var(--bg-surface);
    border: 1px solid var(--border-light);
  }

  .cart-item-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .cart-item-copy {
    min-width: 0;
  }

  .cart-item-title-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 4px;
  }

  .cart-item-title-row h3 {
    margin: 0;
    font-size: 1.06rem;
    line-height: 1.25;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .cart-unit-price {
    color: var(--text-secondary);
    font-size: 0.88rem;
    font-weight: 800;
    flex: 0 0 auto;
  }

  .cart-item-meta {
    color: var(--text-secondary);
    font-size: 0.86rem;
    margin: 0 0 12px;
  }

  .cart-item-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .cart-remove-btn {
    padding: 0 10px;
    min-height: 36px;
    color: var(--text-muted);
    background: transparent;
    border-color: var(--border-light);
  }

  .cart-remove-btn:hover {
    color: var(--danger);
    border-color: rgba(226, 55, 68, 0.24);
    background: rgba(226, 55, 68, 0.05);
  }

  .cart-line-total {
    text-align: right;
    align-self: stretch;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
  }

  .cart-line-total span {
    color: var(--text-secondary);
    font-size: 0.78rem;
    font-weight: 700;
  }

  .cart-line-total strong {
    color: var(--text-primary);
    font-size: 1.08rem;
  }

  .cart-summary-panel {
    position: sticky;
    top: 94px;
    overflow: hidden;
  }

  .cart-summary-body {
    padding: 18px 20px 20px;
  }

  .cart-summary-block {
    padding-bottom: 18px;
    margin-bottom: 18px;
    border-bottom: 1px solid var(--border-light);
  }

  .cart-summary-block:last-child {
    margin-bottom: 0;
    padding-bottom: 0;
    border-bottom: 0;
  }

  .cart-block-title {
    margin: 0 0 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-primary);
    font-size: 0.95rem;
    font-weight: 900;
  }

  .cart-block-title svg {
    color: var(--brand-red);
  }

  .cart-coupon-form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
  }

  .cart-coupon-field {
    min-width: 0;
    min-height: 40px;
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    padding: 0 12px;
    color: var(--text-primary);
    background: var(--bg-card);
    font-size: 0.9rem;
    font-weight: 800;
    outline: none;
    text-transform: uppercase;
  }

  .cart-coupon-field:focus {
    border-color: var(--brand-red);
  }

  .cart-coupon-chips {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
    margin-top: 10px;
  }

  .cart-coupon-chip {
    justify-content: space-between;
    min-height: 44px;
    padding: 0 12px;
    color: var(--text-primary);
    background: var(--bg-surface);
    border-color: var(--border-light);
  }

  .cart-coupon-chip span {
    color: var(--text-secondary);
    font-size: 0.78rem;
    font-weight: 700;
  }

  .cart-coupon-chip:hover {
    color: var(--brand-red);
    border-color: rgba(247, 55, 79, 0.26);
    background: rgba(247, 55, 79, 0.05);
  }

  .cart-applied-coupon {
    min-height: 46px;
    padding: 10px 12px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    border-radius: 8px;
    border: 1px dashed rgba(96, 178, 70, 0.45);
    background: rgba(96, 178, 70, 0.07);
  }

  .cart-applied-coupon strong {
    display: block;
    color: var(--success);
    font-size: 0.9rem;
  }

  .cart-applied-coupon span {
    display: block;
    color: var(--text-secondary);
    font-size: 0.78rem;
    margin-top: 2px;
  }

  .cart-applied-coupon button {
    border: 0;
    background: transparent;
    color: var(--danger);
    font-size: 0.78rem;
    font-weight: 900;
    cursor: pointer;
  }

  .cart-error-text {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--danger);
    margin: 8px 0 0;
    font-size: 0.82rem;
    font-weight: 800;
  }

  .cart-split-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .cart-split-toggle {
    width: 100%;
    min-height: 42px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    color: var(--text-primary);
    background: var(--bg-card);
    font-weight: 900;
    cursor: pointer;
  }

  .cart-split-toggle:hover {
    color: var(--brand-red);
    background: rgba(247, 55, 79, 0.06);
  }

  .cart-split-copy p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 0.84rem;
  }

  .cart-split-copy strong {
    display: block;
    color: var(--text-primary);
    font-size: 1.1rem;
    margin-top: 3px;
  }

  .cart-delivery-meter {
    display: grid;
    gap: 8px;
  }

  .cart-meter-top {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    color: var(--text-secondary);
    font-size: 0.82rem;
    font-weight: 800;
  }

  .cart-meter-track {
    height: 8px;
    border-radius: 8px;
    background: var(--bg-surface-hover);
    overflow: hidden;
  }

  .cart-meter-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, var(--success), var(--brand-red));
  }

  .cart-delivery-note {
    margin: 0;
    color: var(--text-secondary);
    font-size: 0.82rem;
    line-height: 1.45;
  }

  .cart-bill-list {
    display: grid;
    gap: 10px;
  }

  .cart-bill-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--text-secondary);
    font-size: 0.9rem;
  }

  .cart-bill-row span:first-child {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .cart-bill-row strong,
  .cart-bill-row span:last-child {
    color: var(--text-primary);
    font-weight: 900;
    text-align: right;
  }

  .cart-bill-row.discount span,
  .cart-bill-row.discount strong {
    color: var(--success);
  }

  .cart-bill-row.surge span,
  .cart-bill-row.surge strong {
    color: var(--brand-red);
  }

  .cart-bill-total {
    margin-top: 4px;
    padding-top: 14px;
    border-top: 1px dashed var(--border-medium);
    font-size: 1.08rem;
  }

  .cart-checkout-btn {
    width: 100%;
    min-height: 54px;
    padding: 0 16px;
    color: #fff;
    background: linear-gradient(135deg, var(--success), #3c9a34);
    box-shadow: 0 14px 28px rgba(96, 178, 70, 0.24);
    justify-content: space-between;
    font-size: 0.96rem;
  }

  .cart-checkout-btn:hover {
    color: #fff;
    transform: translateY(-2px);
    box-shadow: 0 18px 34px rgba(96, 178, 70, 0.32);
  }

  .cart-checkout-btn strong {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .cart-secure-note {
    margin: 12px 0 0;
    color: var(--text-secondary);
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.82rem;
    line-height: 1.4;
  }

  .cart-secure-note svg {
    color: var(--success);
    flex: 0 0 auto;
  }

  [data-theme="dark"] .cart-empty-visual {
    background: #09090b;
  }

  [data-theme="dark"] .cart-hero-band {
    background:
      linear-gradient(135deg, rgba(255, 77, 106, 0.12), rgba(111, 207, 111, 0.06)),
      var(--surface-card);
  }

  [data-theme="dark"] .cart-stat-tile,
  [data-theme="dark"] .cart-secondary-link,
  [data-theme="dark"] .cart-clear-btn,
  [data-theme="dark"] .cart-coupon-chip,
  [data-theme="dark"] .cart-coupon-field {
    background: #121216;
  }

  @media (max-width: 980px) {
    .cart-hero-band,
    .cart-workspace,
    .cart-empty-page {
      grid-template-columns: 1fr;
    }

    .cart-summary-panel {
      position: static;
    }

    .cart-hero-stats {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 680px) {
    .cart-redesign-page,
    .cart-empty-page {
      width: min(100% - 28px, 1180px);
      margin-top: 16px;
    }

    .cart-hero-band,
    .cart-panel-heading,
    .cart-summary-heading,
    .cart-summary-body,
    .cart-empty-copy {
      padding: 18px;
    }

    .cart-hero-copy h1,
    .cart-empty-copy h1 {
      font-size: 1.65rem;
    }

    .cart-hero-stats {
      grid-template-columns: 1fr;
    }

    .cart-line-item {
      grid-template-columns: 84px minmax(0, 1fr);
      align-items: start;
    }

    .cart-item-media {
      width: 84px;
    }

    .cart-line-total {
      grid-column: 1 / -1;
      flex-direction: row;
      justify-content: space-between;
      text-align: left;
      padding-top: 10px;
      border-top: 1px dashed var(--border-light);
    }

    .cart-item-title-row {
      display: block;
    }

    .cart-unit-price {
      display: inline-block;
      margin-top: 4px;
    }

    .cart-ai-strip {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .cart-ai-action {
      grid-column: 1 / -1;
      width: 100%;
    }

    .cart-split-row {
      align-items: stretch;
      flex-direction: column;
    }

    .cart-coupon-form {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 440px) {
    .cart-line-item {
      grid-template-columns: 1fr;
    }

    .cart-item-media {
      width: 100%;
      aspect-ratio: 16 / 9;
    }

    .cart-item-actions,
    .cart-hero-actions {
      align-items: stretch;
      flex-direction: column;
    }

    .cart-secondary-link,
    .cart-clear-btn,
    .cart-remove-btn,
    .cart-primary-link {
      width: 100%;
    }

  }

  /* ── Cart Stock & Approval Warning / Actions ── */
  .cart-stock-approval-box {
    margin-top: 10px;
    padding: 10px 12px;
    border-radius: 8px;
    background: rgba(234, 88, 12, 0.07);
    border: 1px solid rgba(234, 88, 12, 0.22);
    display: flex;
    flex-direction: column;
    gap: 8px;
    animation: fadeInReqBox 0.25s ease-out;
  }

  @keyframes fadeInReqBox {
    from { opacity: 0; transform: translateY(-4px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .cart-stock-warning-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .cart-available-tag {
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--text-secondary);
    background: var(--surface-card);
    border: 1px solid var(--border-medium);
    padding: 2px 8px;
    border-radius: 6px;
  }

  .cart-additional-warning {
    font-size: 0.80rem;
    font-weight: 700;
    color: #ea580c;
  }

  .cart-request-action-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .cart-request-approval-btn {
    min-height: 36px;
    padding: 6px 16px;
    font-size: 0.82rem;
    font-weight: 800;
    color: #ffffff;
    background: #ea580c;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.22s ease;
    box-shadow: 0 2px 8px rgba(234, 88, 12, 0.25);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .cart-request-approval-btn:hover:not(:disabled) {
    background: #c2410c;
    transform: scale(1.02);
  }

  .cart-request-approval-btn.is-sending {
    opacity: 0.8;
    cursor: wait;
  }

  .cart-request-approval-btn.is-sent {
    background: #16a34a;
    box-shadow: 0 2px 8px rgba(22, 163, 74, 0.25);
    cursor: default;
  }

  .cart-request-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.80rem;
    font-weight: 700;
    padding: 4px 10px;
    border-radius: 6px;
  }

  .cart-request-status-pill.is-pending {
    background: rgba(234, 88, 12, 0.12);
    color: #c2410c;
    border: 1px solid rgba(234, 88, 12, 0.3);
  }

  .cart-request-status-pill.is-approved {
    background: rgba(22, 163, 74, 0.12);
    color: #16a34a;
    border: 1px solid rgba(22, 163, 74, 0.3);
  }

  .cart-request-status-pill.is-rejected {
    background: rgba(220, 38, 38, 0.12);
    color: #dc2626;
    border: 1px solid rgba(220, 38, 38, 0.3);
  }
`;

const Cart = () => {
  const { cart, updateQuantity, removeFromCart, clearCart, coupon, applyCoupon, removeCoupon } = useCart();
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();

  const [promoCode, setPromoCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [isSplitting, setIsSplitting] = useState(false);
  const [splitCount, setSplitCount] = useState(2);
  const [stockRequests, setStockRequests] = useState({});
  const [requestingItemIds, setRequestingItemIds] = useState({});
  const [liveStockMap, setLiveStockMap] = useState({});

  const items = useMemo(() => getCartItems(cart), [cart]);

  const firstRestId = items?.[0]?.restaurantId || items?.[0]?.restaurant_id || cart?.restaurantId;

  useEffect(() => {
    if (!items || items.length === 0 || !firstRestId) return;

    const fetchMenuStock = async () => {
      try {
        const res = await axios.get(`/api/menu?restaurantId=${firstRestId}`);
        const menuItems = res.data?.menuList || res.data?.menu || (Array.isArray(res.data) ? res.data : []);
        if (Array.isArray(menuItems)) {
          const map = {};
          for (const m of menuItems) {
            const mId = m.menuId || m.itemId || m.id;
            if (mId && m.quantity !== undefined && m.quantity !== null) {
              map[mId] = Number(m.quantity);
            }
          }
          setLiveStockMap(prev => ({ ...prev, ...map }));
        }
      } catch {
        // silent fallback
      }
    };
    fetchMenuStock();
  }, [firstRestId, items?.length]);

  const getAvailableStockForItem = useCallback((item) => {
    const itemId = getItemId(item);
    if (liveStockMap[itemId] !== undefined && liveStockMap[itemId] !== null) {
      return Number(liveStockMap[itemId]);
    }
    if (item.availableQuantity !== undefined && item.availableQuantity !== null && item.availableQuantity >= 0) {
      return Number(item.availableQuantity);
    }
    if (item.quantityInStock !== undefined && item.quantityInStock !== null && item.quantityInStock >= 0) {
      return Number(item.quantityInStock);
    }
    if (item.stock !== undefined && item.stock !== null && item.stock >= 0) {
      return Number(item.stock);
    }
    return Infinity;
  }, [liveStockMap]);
  const itemSignature = useMemo(() => (
    items.map(item => `${getItemId(item)}:${item.quantity}:${item.price}`).join('|')
  ), [items]);

  const itemCount = Number(cart?.itemCount ?? items.reduce((sum, item) => sum + Number(item.quantity || 0), 0));
  const subtotal = Number(cart?.subtotal || 0);
  const shipping = Number(cart?.shipping || 0);
  const tax = Number(cart?.tax || 0);
  const discount = Number(cart?.discount || 0);
  const total = Number(cart?.total || 0);
  const surgeFee = Number(cart?.surgeFee || 0);
  const surgeMultiplier = Number(cart?.surgeMultiplier || 1);
  const surgeReason = cart?.surgeReason || 'High demand';
  const baseDeliveryFee = surgeMultiplier > 1 ? Math.max(0, shipping - surgeFee) : shipping;
  const splitShare = total / Math.max(2, splitCount);
  const subtotalMarkerRemaining = Math.max(0, SUBTOTAL_MARKER - subtotal);
  const subtotalMarkerProgress = Math.min(100, (subtotal / SUBTOTAL_MARKER) * 100);

  useEffect(() => {
    if (!user) return;
    const fetchStockRequests = async () => {
      try {
        const res = await axios.get('/api/stock-requests');
        if (res.data?.requests) {
          const map = {};
          for (const r of res.data.requests) {
            if (r.status === 'PENDING' || r.status === 'APPROVED') {
              if (!map[r.menuItemId] || map[r.menuItemId].id < r.id) {
                map[r.menuItemId] = r;
              }
            }
          }
          setStockRequests(map);
        }
      } catch (err) {
        // silent fallback
      }
    };
    fetchStockRequests();
  }, [user]);

  const ssePath = useMemo(() => {
    if (!user) return null;
    return window.location.pathname.startsWith('/zingbite')
      ? `/zingbite/api/stream?topic=user_orders`
      : `/api/stream?topic=user_orders`;
  }, [user]);

  useSSE(ssePath, (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload?.event === 'stock_request_updated') {
        setStockRequests(prev => ({
          ...prev,
          [payload.menuItemId]: {
            ...(prev[payload.menuItemId] || {}),
            id: payload.requestId,
            status: payload.status,
            menuItemId: payload.menuItemId,
            requestedQuantity: payload.requestedQuantity
          }
        }));
      }
    } catch (e) {
      // ignore parsing errors
    }
  }, { enabled: !!user });

  const handleRequestApproval = async (item) => {
    const itemId = getItemId(item);
    const quantity = Number(item.quantity || 1);

    setRequestingItemIds(prev => ({ ...prev, [itemId]: 'SENDING' }));

    try {
      const res = await axios.post('/api/stock-requests', {
        action: 'create',
        menuItemId: itemId,
        requestedQuantity: quantity
      });

      setRequestingItemIds(prev => ({ ...prev, [itemId]: 'SENT' }));
      if (res.data?.stockRequest) {
        const reqData = res.data.stockRequest;
        setStockRequests(prev => ({
          ...prev,
          [itemId]: reqData
        }));
      }
      setTimeout(() => {
        setRequestingItemIds(prev => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
      }, 1400);
    } catch (err) {
      setRequestingItemIds(prev => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchOptimization = async () => {
      if (items.length === 0) {
        setAiSuggestion(null);
        return;
      }

      try {
        const formattedItems = items.map(item => ({
          menuId: getItemId(item),
          name: getItemName(item),
          price: item.price,
          quantity: item.quantity
        }));
        const res = await axios.post('/api/ai/cart-optimize', { cartItems: formattedItems });
        if (!ignore) {
          setAiSuggestion(res.data?.optimizationAvailable ? res.data.message : null);
        }
      } catch (err) {
        if (!ignore) setAiSuggestion(null);
        console.error('AI Cart Optimization Error:', err);
      }
    };

    fetchOptimization();
    return () => {
      ignore = true;
    };
  }, [itemSignature]);

  const handleApplyPromo = async () => {
    const code = promoCode.trim();
    setCouponError('');

    if (!code) {
      setCouponError('Enter a promo code');
      return;
    }

    const res = await applyCoupon(code);
    if (!res.success) {
      setCouponError(res.message);
      return;
    }

    setPromoCode('');
  };

  const handleQuickApply = async (code) => {
    setCouponError('');
    const res = await applyCoupon(code);
    if (!res.success) {
      setCouponError(res.message);
      return false;
    }
    return true;
  };

  const hasUnapprovedStockRequests = useMemo(() => {
    return items.some(item => {
      const itemId = getItemId(item);
      const quantity = Number(item.quantity || 1);
      const availableStock = getAvailableStockForItem(item);
      if (Number.isFinite(availableStock) && quantity > availableStock && availableStock >= 0) {
        const req = stockRequests[itemId];
        return !req || req.status !== 'APPROVED' || Number(req.requestedQuantity) < quantity;
      }
      return false;
    });
  }, [items, stockRequests, getAvailableStockForItem]);

  const handleCheckout = () => {
    if (hasUnapprovedStockRequests) return;
    navigate(user ? '/checkout' : '/login?redirect=/checkout');
  };

  if (!cart || items.length === 0) {
    return (
      <>
        <style>{cartStyles}</style>
        <div className="cart-empty-page page-enter">
          <div className="cart-empty-visual" aria-hidden="true">
            <img src={EMPTY_CART_IMAGE} alt="" />
          </div>
          <div className="cart-empty-copy">
            <div className="cart-empty-icon">
              <ShoppingCart size={22} />
            </div>
            <h1>Your cart is waiting</h1>
            <p>Pick a favorite kitchen and bring something delicious back here.</p>
            <Link to="/" className="cart-primary-link">
              <UtensilsCrossed size={17} />
              Browse restaurants
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{cartStyles}</style>

      <div className="cart-redesign-page page-enter">
        <section className="cart-hero-band" aria-labelledby="cart-page-title">
          <div className="cart-hero-copy">
            <span className="cart-eyebrow">
              <ShoppingBag size={16} />
              ZingBite cart
            </span>
            <h1 id="cart-page-title">Your order is almost ready</h1>
            <p>
              {itemCount} item{itemCount === 1 ? '' : 's'} in a clean summary, with totals ready for one last glance before checkout.
            </p>
            <div className="cart-hero-actions">
              <Link to="/" className="cart-secondary-link">
                <UtensilsCrossed size={16} />
                Add more dishes
              </Link>
              <button type="button" className="cart-clear-btn" onClick={clearCart}>
                <Trash2 size={16} />
                Clear cart
              </button>
            </div>
          </div>

          <div className="cart-hero-stats" aria-label="Cart totals">
            <div className="cart-stat-tile">
              <span>Items</span>
              <strong>{itemCount}</strong>
            </div>
            <div className="cart-stat-tile">
              <span>Subtotal</span>
              <strong>&#8377;{formatMoney(subtotal)}</strong>
            </div>
            <div className="cart-stat-tile">
              <span>To pay</span>
              <strong>&#8377;{formatMoney(total)}</strong>
            </div>
          </div>
        </section>

        <div className="cart-workspace">
          <section className="cart-items-panel" aria-labelledby="cart-items-title">
            <div className="cart-panel-heading">
              <div className="cart-panel-title">
                <span className="cart-panel-icon">
                  <ShoppingBag size={20} />
                </span>
                <div>
                  <h2 id="cart-items-title">Order items</h2>
                  <p>Fresh selections from your current basket</p>
                </div>
              </div>
              <span className="cart-item-count">{itemCount} item{itemCount === 1 ? '' : 's'}</span>
            </div>

            {aiSuggestion && (
              <div className="cart-ai-strip" role="status">
                <Sparkles size={19} />
                <p>{aiSuggestion}</p>
                <button
                  type="button"
                  className="cart-ai-action"
                  onClick={async () => {
                    const success = await handleQuickApply('ZING50');
                    if (success) {
                      setAiSuggestion(null);
                    }
                  }}
                >
                  <BadgePercent size={15} />
                  Apply deal
                </button>
              </div>
            )}

            <div className="cart-items-list">
              {items.map((item) => {
                const itemId = getItemId(item);
                const itemName = getItemName(item);
                const quantity = Number(item.quantity || 1);
                const price = Number(item.price || 0);
                const lineTotal = price * quantity;

                const availableStock = getAvailableStockForItem(item);
                const isExceedingStock = Number.isFinite(availableStock) && quantity > availableStock && availableStock >= 0;
                const additionalQty = isExceedingStock ? quantity - availableStock : 0;
                const currentRequest = stockRequests[itemId];

                let requestStatus = requestingItemIds[itemId];
                if (!requestStatus) {
                  if (!isExceedingStock) {
                    requestStatus = 'NOT_REQUIRED';
                  } else if (!currentRequest) {
                    requestStatus = 'REQUIRES_APPROVAL';
                  } else if (currentRequest.status === 'APPROVED') {
                    if (Number(currentRequest.requestedQuantity) >= quantity) {
                      requestStatus = 'APPROVED';
                    } else {
                      requestStatus = 'REQUIRES_APPROVAL';
                    }
                  } else if (currentRequest.status === 'PENDING') {
                    if (Number(currentRequest.requestedQuantity) === quantity) {
                      requestStatus = 'PENDING';
                    } else {
                      requestStatus = 'REQUIRES_APPROVAL';
                    }
                  } else if (currentRequest.status === 'REJECTED') {
                    if (Number(currentRequest.requestedQuantity) === quantity) {
                      requestStatus = 'REJECTED';
                    } else {
                      requestStatus = 'REQUIRES_APPROVAL';
                    }
                  } else {
                    requestStatus = 'REQUIRES_APPROVAL';
                  }
                }

                return (
                  <article key={itemId || itemName} className="cart-line-item">
                    <div className="cart-item-media">
                      <img
                        src={getItemImage(item)}
                        alt={itemName}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = DEFAULT_DISH_IMAGE;
                        }}
                      />
                    </div>

                    <div className="cart-item-copy">
                      <div className="cart-item-title-row">
                        <h3>{itemName}</h3>
                        <span className="cart-unit-price">&#8377;{formatMoney(price)}</span>
                      </div>
                      <p className="cart-item-meta">
                        {quantity} x &#8377;{formatMoney(price)}
                      </p>
                      <div className="cart-item-actions">
                        <QuantityStepper
                          value={quantity}
                          min={0}
                          max={200}
                          label={`quantity for ${itemName}`}
                          onChange={(nextQuantity) => {
                            updateQuantity(itemId, nextQuantity);
                            if (nextQuantity <= availableStock) {
                              setStockRequests(prev => {
                                if (prev[itemId]?.status === 'REJECTED') {
                                  const next = { ...prev };
                                  delete next[itemId];
                                  return next;
                                }
                                return prev;
                              });
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="cart-remove-btn"
                          onClick={() => {
                            removeFromCart(itemId);
                            setStockRequests(prev => {
                              const next = { ...prev };
                              delete next[itemId];
                              return next;
                            });
                          }}
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      </div>

                      {isExceedingStock && (
                        <div className="cart-stock-approval-box">
                          <div className="cart-stock-warning-row">
                            <span className="cart-available-tag">{availableStock} available</span>
                            <span className="cart-additional-warning">
                              ⚠ {additionalQty} additional item{additionalQty > 1 ? 's require' : ' requires'} restaurant approval
                            </span>
                          </div>

                          <div className="cart-request-action-row">
                            {requestStatus === 'REQUIRES_APPROVAL' && (
                              <button
                                type="button"
                                className="cart-request-approval-btn"
                                onClick={() => handleRequestApproval(item)}
                              >
                                Request Restaurant Approval
                              </button>
                            )}

                            {requestStatus === 'SENDING' && (
                              <button type="button" className="cart-request-approval-btn is-sending" disabled>
                                Sending Request...
                              </button>
                            )}

                            {requestStatus === 'SENT' && (
                              <button type="button" className="cart-request-approval-btn is-sent" disabled>
                                Request Sent ✓
                              </button>
                            )}

                            {requestStatus === 'PENDING' && (
                              <div className="cart-request-status-pill is-pending">
                                <span>⏳ Pending Admin Approval</span>
                              </div>
                            )}

                            {requestStatus === 'APPROVED' && (
                              <div className="cart-request-status-pill is-approved">
                                <span>✓ Request Approved</span>
                              </div>
                            )}

                            {requestStatus === 'REJECTED' && (
                              <div className="cart-request-status-pill is-rejected" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                                <span>Restaurant declined previous request for {currentRequest?.requestedQuantity || quantity} portions. Reduce to {availableStock}, or:</span>
                                <button
                                  type="button"
                                  className="cart-request-approval-btn"
                                  style={{ padding: '4px 10px', fontSize: '0.80rem' }}
                                  onClick={() => handleRequestApproval(item)}
                                >
                                  Request Again
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="cart-line-total">
                      <span>Line total</span>
                      <strong>&#8377;{formatMoney(lineTotal)}</strong>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <aside className="cart-summary-panel" aria-labelledby="cart-summary-title">
            <div className="cart-summary-heading">
              <div className="cart-summary-title">
                <span className="cart-summary-icon">
                  <CreditCard size={20} />
                </span>
                <div>
                  <h2 id="cart-summary-title">Checkout summary</h2>
                  <p>Coupons, delivery, taxes, and total</p>
                </div>
              </div>
            </div>

            <div className="cart-summary-body">
              <div className="cart-summary-block">
                <h3 className="cart-block-title">
                  <Tag size={16} />
                  Promo code
                </h3>

                {coupon ? (
                  <div className="cart-applied-coupon">
                    <div>
                      <strong>{coupon.code}</strong>
                      <span>{coupon.description}</span>
                    </div>
                    <button type="button" onClick={removeCoupon}>Remove</button>
                  </div>
                ) : (
                  <>
                    <div className="cart-coupon-form">
                      <input
                        type="text"
                        className="cart-coupon-field"
                        placeholder="ZING50"
                        value={promoCode}
                        onChange={event => setPromoCode(event.target.value)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') handleApplyPromo();
                        }}
                      />
                      <button type="button" className="cart-coupon-apply" onClick={handleApplyPromo}>
                        Apply
                      </button>
                    </div>

                    <div className="cart-coupon-chips">
                      {QUICK_COUPONS.map(quickCoupon => (
                        <button
                          key={quickCoupon.code}
                          type="button"
                          className="cart-coupon-chip"
                          onClick={() => handleQuickApply(quickCoupon.code)}
                        >
                          <strong>{quickCoupon.title}</strong>
                          <span>{quickCoupon.meta}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {couponError && (
                  <p className="cart-error-text">
                    <AlertCircle size={14} />
                    {couponError}
                  </p>
                )}
              </div>

              <div className="cart-summary-block">
                <h3 className="cart-block-title">
                  <Users size={16} />
                  Split total
                </h3>
                {isSplitting ? (
                  <div className="cart-split-row">
                    <div className="cart-split-copy">
                      <p>Each share</p>
                      <strong>&#8377;{formatMoney(splitShare)}</strong>
                    </div>
                    <QuantityStepper
                      value={splitCount}
                      min={2}
                      max={20}
                      size="compact"
                      label="people splitting the bill"
                      onChange={setSplitCount}
                    />
                  </div>
                ) : (
                  <button type="button" className="cart-split-toggle" onClick={() => setIsSplitting(true)}>
                    <Users size={15} />
                    Split bill
                  </button>
                )}
              </div>

              <div className="cart-summary-block">
                <h3 className="cart-block-title">
                  <Truck size={16} />
                  Subtotal marker
                </h3>
                <div className="cart-delivery-meter">
                  <div className="cart-meter-top">
                    <span>&#8377;0</span>
                    <span>&#8377;{SUBTOTAL_MARKER}</span>
                  </div>
                  <div className="cart-meter-track" aria-hidden="true">
                    <span className="cart-meter-fill" style={{ width: `${subtotalMarkerProgress}%` }} />
                  </div>
                  <p className="cart-delivery-note">
                    {subtotalMarkerRemaining > 0
                      ? <>Add &#8377;{formatMoney(subtotalMarkerRemaining)} more to cross the &#8377;{SUBTOTAL_MARKER} basket marker.</>
                      : <>This basket has crossed the &#8377;{SUBTOTAL_MARKER} marker.</>}
                  </p>
                </div>
              </div>

              <div className="cart-summary-block">
                <h3 className="cart-block-title">
                  <ShoppingCart size={16} />
                  Bill details
                </h3>
                <div className="cart-bill-list">
                  <div className="cart-bill-row">
                    <span>Item total</span>
                    <strong>&#8377;{formatMoney(subtotal)}</strong>
                  </div>
                  <div className="cart-bill-row">
                    <span>
                      <Truck size={13} />
                      Delivery fee
                    </span>
                    <strong>&#8377;{formatMoney(baseDeliveryFee)}</strong>
                  </div>
                  {surgeMultiplier > 1 && (
                    <div className="cart-bill-row surge">
                      <span>Surge charge ({surgeReason})</span>
                      <strong>+&#8377;{formatMoney(surgeFee)}</strong>
                    </div>
                  )}
                  <div className="cart-bill-row">
                    <span>Taxes and charges</span>
                    <strong>&#8377;{formatMoney(tax)}</strong>
                  </div>
                  {discount > 0 && (
                    <div className="cart-bill-row discount">
                      <span>
                        <Percent size={13} />
                        Promo discount
                      </span>
                      <strong>-&#8377;{formatMoney(discount)}</strong>
                    </div>
                  )}
                  <div className="cart-bill-row cart-bill-total">
                    <span>To pay</span>
                    <strong>&#8377;{formatMoney(total)}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className={`cart-checkout-btn ${hasUnapprovedStockRequests ? 'is-disabled' : ''}`}
                disabled={hasUnapprovedStockRequests}
                onClick={handleCheckout}
                title={hasUnapprovedStockRequests ? 'Please wait for restaurant approval or adjust quantities to available stock' : 'Proceed to checkout'}
              >
                <span>{hasUnapprovedStockRequests ? 'Pending Approval' : user ? 'Proceed to pay' : 'Login to proceed'}</span>
                <strong>
                  &#8377;{formatMoney(total)}
                  <ChevronRight size={18} />
                </strong>
              </button>
              <p className="cart-secure-note">
                <ShieldCheck size={15} />
                Secure payment starts on the next step.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
};

export default Cart;
