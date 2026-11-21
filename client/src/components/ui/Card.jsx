import { Children, createContext, isValidElement, useContext } from 'react';

const CardContext = createContext({ bodyClassName: '' });

/**
 * Card shell. `bodyClassName` is applied to nested CardBody instances through
 * context, and to an implicit body when the card only contains loose content.
 */
export default function Card({ children, className = '', bodyClassName = '', ...rest }) {
  const hasCardBody = Children.toArray(children).some(
    (child) => isValidElement(child) && (child.type === CardBody || child.type?.displayName === 'CardBody'),
  );
  const content = !hasCardBody && bodyClassName ? <CardBody className={bodyClassName}>{children}</CardBody> : children;

  return (
    <CardContext.Provider value={{ bodyClassName }}>
      <div className={`ui-card ${className}`} {...rest}>
        {content}
      </div>
    </CardContext.Provider>
  );
}

export function CardHeader({ title, subtitle, action, actions, className = '', titleClassName = '', ...rest }) {
  const trailing = action ?? actions;
  return (
    <div
      className={`flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 ${className}`}
      {...rest}
    >
      <div className="min-w-0">
        {title && <h3 className={`text-sm font-semibold text-slate-900 ${titleClassName}`}>{title}</h3>}
        {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {trailing && <div className="flex shrink-0 flex-wrap items-center gap-2">{trailing}</div>}
    </div>
  );
}

export function CardBody({ children, className = '', ...rest }) {
  const { bodyClassName } = useContext(CardContext);
  return (
    <div className={`px-5 py-4 ${bodyClassName} ${className}`} {...rest}>
      {children}
    </div>
  );
}

CardBody.displayName = 'CardBody';
