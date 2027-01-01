import { useState, useEffect, useRef } from 'react';

export default function Autocomplete({
  options,
  value,
  onChange,
  placeholder,
  style,
  isObject,
  prefix = '',
  dropUp = false,
  id,
  ariaLabel,
  required = true,
  maxDigits = null,
  dir,
  inputStyle,
  inputMode,
  maxLength
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isFiltering, setIsFiltering] = useState(false);
  const wrapperRef = useRef(null);

  const stripPrefix = (str) => {
    const s = String(str || '');
    return prefix && s.startsWith(prefix) ? s.slice(prefix.length) : s;
  };

  useEffect(() => {
    if (!isFiltering) {
      setSearchTerm(stripPrefix(value));
    }
  }, [value, isFiltering]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
        setIsFiltering(false);
        setSearchTerm(stripPrefix(value));
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [value]);

  const filteredOptions = options.filter(opt => {
    if (!isFiltering || !searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase().replace(/^\+/, '');
    if (isObject) {
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().replace(/^\+/, '').includes(q)
      );
    }
    return opt.toLowerCase().includes(q);
  });

  const handleInputChange = (e) => {
    let raw = e.target.value;
    if (prefix && raw.startsWith(prefix)) {
      raw = raw.slice(prefix.length);
    }
    setSearchTerm(raw);
    setIsFiltering(true);
    setIsOpen(true);

    if (isObject) {
      const trimmed = raw.trim();
      if (/^\d*$/.test(trimmed)) {
        const digitsOnly = maxDigits ? trimmed.slice(0, maxDigits) : trimmed;
        if (maxDigits && digitsOnly !== raw) {
          setSearchTerm(digitsOnly);
        }
        onChange(digitsOnly ? `${prefix}${digitsOnly}` : '');
      }
    } else {
      onChange(raw);
    }
  };

  return (
    <div className="autocomplete-container" ref={wrapperRef} style={style}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        {prefix && (
          <span
            style={{
              position: 'absolute', left: '12px', color: 'var(--text-main)',
              fontWeight: 800, fontSize: '0.95rem', pointerEvents: 'none', userSelect: 'none'
            }}
          >
            {prefix}
          </span>
        )}
        <input
          id={id}
          type="text"
          dir={dir}
          inputMode={inputMode}
          maxLength={maxLength}
          aria-label={ariaLabel}
          className="vibrant-input"
          style={{
            marginBottom: 0,
            paddingLeft: prefix ? '24px' : undefined,
            unicodeBidi: dir === 'ltr' ? 'isolate' : undefined,
            ...inputStyle
          }}
          placeholder={placeholder}
          value={searchTerm}
          onChange={handleInputChange}
          onFocus={() => {
            setIsFiltering(false);
            setIsOpen(true);
          }}
          required={required}
          autoComplete="off"
        />
      </div>
      {isOpen && filteredOptions.length > 0 && (
        <ul className={`autocomplete-dropdown ${dropUp ? 'drop-up' : ''}`}>
          {filteredOptions.map((opt, i) => (
            <li
              key={i}
              className="autocomplete-item"
              onMouseDown={(e) => {
                e.preventDefault();
                const selectedVal = isObject ? opt.value : opt;
                setSearchTerm(stripPrefix(selectedVal));
                onChange(selectedVal);
                setIsFiltering(false);
                setIsOpen(false);
              }}
            >
              {isObject ? (
                <>
                  <span>{opt.label}</span>
                  <span style={{ color: 'var(--accent-green)', fontFamily: 'monospace', fontWeight: 800 }}>{opt.value}</span>
                </>
              ) : (
                opt
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}