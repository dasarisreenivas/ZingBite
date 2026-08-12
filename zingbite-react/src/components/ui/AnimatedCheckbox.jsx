import { Check } from 'lucide-react';
import { cx } from './index.jsx';

export default function AnimatedCheckbox({ checked, className, ...props }) {
  return (
    <span className={cx('animated-checkbox', checked && 'is-checked', className)}>
      <input type="checkbox" checked={checked} {...props} />
      <span className="animated-checkbox__box" aria-hidden="true">
        <Check size={13} strokeWidth={3.5} />
      </span>
    </span>
  );
}
