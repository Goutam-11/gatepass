import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { usePopoverPlacement } from "../lib/usePopoverPlacement";
import { CheckIcon, ChevronDownIcon } from "./icons";
import { popoverSideClass } from "./popoverSideClass";

export type FilterMenuOption = {
  readonly value: string;
  readonly label: string;
};

export type FilterMenuProps = {
  /** Accessible name of the trigger and the listbox, e.g. "Price". */
  label: string;
  value: string;
  options: readonly FilterMenuOption[];
  onChange(value: string): void;
};

/** One option's look: the active row is highlighted, the rest are quiet. */
function optionClass(active: boolean): string {
  return active
    ? "flex cursor-pointer items-center justify-between gap-2 rounded-[0.4375rem] bg-surface-2 px-2.5 py-1.5 text-[0.8125rem] text-ink"
    : "flex cursor-pointer items-center justify-between gap-2 rounded-[0.4375rem] px-2.5 py-1.5 text-[0.8125rem] text-ink-2";
}

/**
 * A filter that opens a list, not a native select: the trigger is the same
 * `chip chip-select` the toolbar already uses, and the list is a real listbox —
 * the current option is marked, the keyboard moves a visible active row, and
 * Escape, a choice or a click outside closes it. The event-page and organizer
 * console filters can use it without inheriting the browser's popup.
 */
export function FilterMenu({ label, value, options, onChange }: FilterMenuProps) {
  const listboxId = useId();
  const optionId = (index: number): string => `${listboxId}-option-${index}`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);
  const placement = usePopoverPlacement(triggerRef, listboxRef, open);

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  function close(focusTrigger: boolean): void {
    setOpen(false);
    if (focusTrigger) {
      triggerRef.current?.focus();
    }
  }

  function openMenu(): void {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  // Focus lands in the list; a pointer press anywhere else closes it.
  useEffect(() => {
    if (!open) {
      return;
    }

    listboxRef.current?.focus({ preventScroll: true });

    function onPointerDown(event: PointerEvent): void {
      const target = event.target;
      if (
        rootRef.current !== null &&
        target instanceof Node &&
        !rootRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function choose(index: number): void {
    const option = options[index];
    if (option === undefined) {
      return;
    }

    onChange(option.value);
    close(true);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLUListElement>): void {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % options.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + options.length) % options.length);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
      default:
        break;
    }
  }

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        className="chip chip-select"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (open) {
            close(true);
          } else {
            openMenu();
          }
        }}
      >
        {selected?.label ?? label}
        <ChevronDownIcon />
      </button>

      {open ? (
        <ul
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={optionId(activeIndex)}
          onKeyDown={handleKeyDown}
          style={{ maxHeight: placement.maxHeight }}
          className={`absolute left-0 z-40 max-h-[calc(100dvh-2rem)] min-w-[11rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[var(--radius-control)] border border-line bg-surface p-1 shadow-lift sm:left-auto sm:right-0 ${popoverSideClass(placement.side)}`}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={option.value === value}
              data-active={index === activeIndex}
              className={optionClass(index === activeIndex)}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(index)}
            >
              <span>{option.label}</span>
              {option.value === value ? <CheckIcon className="size-3.5" /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
