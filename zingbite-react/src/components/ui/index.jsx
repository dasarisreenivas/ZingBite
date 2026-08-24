import { useState } from 'react';
import { Search, Loader, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { HiMinus, HiPlus } from 'react-icons/hi2';
import ZingBiteInlineLoader from '../loader/ZingBiteInlineLoader';

export function cx(...classes) { return classes.filter(Boolean).join(' '); }

export function Button({ as: Tag = 'button', variant = 'primary', size = 'md', className, children, icon: Icon, iconRight: IconRight, loading, type = 'button', ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-brand/50 disabled:opacity-50 disabled:cursor-not-allowed';
  const variants = { primary: 'bg-brand text-white hover:bg-brand-hover', secondary: 'border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800', ghost: 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800', danger: 'bg-red-600 text-white hover:bg-red-700' };
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-6 py-3 text-base' };
  return (
    <Tag type={Tag === 'button' ? type : undefined} className={cx(base, variants[variant] || variants.primary, sizes[size] || sizes.md, className)} {...props}>
      {loading ? <Loader size={14} className="animate-spin" /> : Icon ? <Icon size={14} /> : null}{children}
      {IconRight && !loading ? <IconRight size={14} /> : null}
    </Tag>
  );
}

export function Card({ as: Tag = 'div', className, children, ...props }) {
  return <Tag className={cx('bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6', className)} {...props}>{children}</Tag>;
}

export function Input({ label, icon: Icon, error, className, ...props }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && <label className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>}
      <div className="relative">
        {Icon && <Icon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />}
        <input className={cx('w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none transition-all', Icon && 'pl-10', error && 'border-red-500')} {...props} />
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

export function Badge({ variant = 'default', children, className }) {
  const variants = { default: 'bg-brand-muted text-brand', success: 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400', danger: 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400', warning: 'bg-yellow-100 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400', info: 'bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400', neutral: 'bg-gray-100 dark:bg-gray-800 text-gray-500' };
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', variants[variant] || variants.default, className)}>{children}</span>;
}

export function LoadingSpinner({ text = 'Loading...' }) {
  return <ZingBiteInlineLoader message={text} logoSize={32} minHeight="200px" />;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && <div className="mb-4 w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400"><Icon size={28} /></div>}
      {title && <h3 className="text-lg font-semibold mb-1">{title}</h3>}
      {description && <p className="text-sm text-gray-500 max-w-sm mb-4">{description}</p>}
      {action}
    </div>
  );
}

export function SearchBar({ value, onChange, placeholder = 'Search...', className }) {
  return (
    <label className={cx('flex items-center gap-3 h-10 px-4 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 transition-all focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20', className)}>
      <Search size={16} className="text-gray-400 shrink-0" />
      <input value={value} onChange={onChange} placeholder={placeholder} className="w-full bg-transparent border-0 outline-none text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400" />
    </label>
  );
}

export function Modal({ open, title, description, icon, children, actions, onClose, className }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <Card className={cx('w-full max-w-md p-8 text-center relative', className)} onClick={e => e.stopPropagation()}>
        {onClose && <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={18} /></button>}
        {icon && <div className="mx-auto mb-4 w-14 h-14 rounded-full bg-brand-muted flex items-center justify-center text-brand">{icon}</div>}
        {title && <h3 className="text-xl font-bold mb-2">{title}</h3>}
        {description && <p className="text-sm text-gray-500 mb-4">{description}</p>}
        {children}
        {actions && <div className="mt-6 flex gap-3 justify-center">{actions}</div>}
      </Card>
    </div>
  );
}

export function FilterPills({ options, value, onChange, className }) {
  return (
    <div className={cx('flex gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800', className)}>
      {options.map((opt) => {
        const val = typeof opt === 'string' ? opt : opt.value;
        const label = typeof opt === 'string' ? opt : opt.label;
        return (
          <button key={val} onClick={() => onChange(val)}
            className={cx('px-3 py-1.5 text-sm font-medium rounded-md transition-all whitespace-nowrap', value === val ? 'bg-white dark:bg-gray-700 text-brand shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300')}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function StatTile({ icon, value, label }) {
  return (
    <div className="flex items-center gap-3 p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl">
      <div className="w-10 h-10 rounded-lg bg-brand-muted flex items-center justify-center text-brand shrink-0">{icon}</div>
      <div>
        <div className="font-display text-lg font-bold">{value}</div>
        <div className="text-xs text-gray-500">{label}</div>
      </div>
    </div>
  );
}

export function DashboardPanel({ title, icon, action, children, className }) {
  return (
    <Card className={cx('p-5', className)}>
      <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-gray-200 dark:border-gray-800">
        <h3 className="flex items-center gap-2 font-display text-lg font-bold">{icon && <span className="text-brand">{icon}</span>}{title}</h3>
        {action}
      </div>
      {children}
    </Card>
  );
}

const stepperValueVariants = {
  enter: (direction) => ({
    y: direction > 0 ? 18 : -18,
    opacity: 0,
    scale: 0.74,
    filter: 'blur(5px)'
  }),
  center: { y: 0, opacity: 1, scale: 1, filter: 'blur(0px)' },
  exit: (direction) => ({
    y: direction > 0 ? -18 : 18,
    opacity: 0,
    scale: 0.74,
    filter: 'blur(5px)'
  })
};

const stepperSizes = {
  compact: {
    button: 'h-9 w-9 text-lg',
    value: 'h-9 w-10 text-lg'
  },
  regular: {
    button: 'h-12 w-12 text-xl',
    value: 'h-12 w-14 text-2xl'
  }
};

export function QuantityStepper({
  value = 50,
  min = 0,
  max = 200,
  onChange,
  onDecrease,
  onIncrease,
  disabled = false,
  decrementDisabled = false,
  incrementDisabled = false,
  label = 'Quantity',
  size = 'regular',
  className
}) {
  const [direction, setDirection] = useState(1);
  const reduceMotion = useReducedMotion();
  const dimensions = stepperSizes[size] || stepperSizes.regular;
  const currentValue = Number(value);
  const canDecrease = !disabled && !decrementDisabled && currentValue > min;
  const canIncrease = !disabled && !incrementDisabled && currentValue < max;

  const changeValue = (nextDirection) => {
    const next = Math.max(min, Math.min(max, currentValue + nextDirection));
    if (next === currentValue) return;

    setDirection(nextDirection);
    if (onChange) {
      onChange(next);
    } else if (nextDirection < 0) {
      onDecrease?.(next);
    } else {
      onIncrease?.(next);
    }
  };

  const buttonMotion = (enabled) => enabled && !reduceMotion ? {
    whileHover: { scale: 1.07 },
    whileTap: { scale: 0.9 },
    transition: { type: 'spring', stiffness: 300, damping: 20 }
  } : {};

  return (
    <div
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[var(--border-medium)] bg-[var(--bg-card)] p-1 shadow-[0_8px_22px_rgba(28,28,28,0.10)]',
        disabled && 'opacity-[0.55]',
        className
      )}
      role="group"
      aria-label={label}
    >
      <motion.button
        type="button"
        className={cx(
          'grid shrink-0 place-items-center rounded-full border-0 bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[0_2px_7px_rgba(28,28,28,0.08)] outline-none transition-colors hover:bg-[var(--brand-tint-medium)] hover:text-[var(--brand-red)] focus-visible:ring-2 focus-visible:ring-[var(--brand-red)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] disabled:cursor-not-allowed disabled:opacity-35',
          dimensions.button
        )}
        disabled={!canDecrease}
        onClick={() => changeValue(-1)}
        aria-label={`Decrease ${label}`}
        title={`Decrease ${label}`}
        {...buttonMotion(canDecrease)}
      >
        <HiMinus aria-hidden="true" />
      </motion.button>

      <span
        className={cx("relative overflow-hidden font-['Outfit',sans-serif] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]", dimensions.value)}
        aria-live="polite"
        aria-atomic="true"
      >
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          <motion.span
            key={currentValue}
            className="absolute inset-0 grid place-items-center"
            custom={direction}
            variants={stepperValueVariants}
            initial={reduceMotion ? false : 'enter'}
            animate="center"
            exit={reduceMotion ? undefined : 'exit'}
            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 140, damping: 16, mass: 1 }}
          >
            {currentValue}
          </motion.span>
        </AnimatePresence>
      </span>

      <motion.button
        type="button"
        className={cx(
          'grid shrink-0 place-items-center rounded-full border-0 bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[0_2px_7px_rgba(28,28,28,0.08)] outline-none transition-colors hover:bg-[var(--brand-tint-medium)] hover:text-[var(--brand-red)] focus-visible:ring-2 focus-visible:ring-[var(--brand-red)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-card)] disabled:cursor-not-allowed disabled:opacity-35',
          dimensions.button
        )}
        disabled={!canIncrease}
        onClick={() => changeValue(1)}
        aria-label={`Increase ${label}`}
        title={`Increase ${label}`}
        {...buttonMotion(canIncrease)}
      >
        <HiPlus aria-hidden="true" />
      </motion.button>
    </div>
  );
}

export function Avatar({ src, name, size = 'md', className }) {
  const sizeMap = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-14 h-14 text-lg' };
  const initials = name ? name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : '?';
  return (
    <div className={cx('rounded-full shrink-0 grid place-items-center font-bold overflow-hidden', sizeMap[size] || sizeMap.md, className)}>
      {src ? <img src={src} alt={name || 'Avatar'} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-brand text-white">{initials}</div>}
    </div>
  );
}

export { FilterPopover, DEFAULT_FILTER_SECTIONS } from '../FilterPopover';
export { AnimatedSearchBar } from './AnimatedSearchBar';
export { AnimatedList } from './AnimatedList';
export { default as Pagination6 } from './pagination-06';
export { default as MorphSlider, DEFAULT_MORPH_IMAGES } from './MorphSlider';
export { default as CircularText, ZingBiteLogo } from './CircularText';
export { default as ClickSpark } from './ClickSpark';
export { default as RestaurantCard } from '../restaurant/RestaurantCard';


