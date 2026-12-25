export default function ConceptInput({ label, onLabelChange, onSubmit, onCancel, placeholder = 'Concept name…' }) {
  return (
    <div className="concept-input">
      <input
        autoFocus
        maxLength={200}
        className="concept-input__label"
        placeholder={placeholder}
        value={label}
        onChange={(e) => onLabelChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) onSubmit();
          if (e.key === 'Escape') onCancel();
        }}
      />
      <div className="concept-input__actions">
        <button className="concept-input__add" onClick={onSubmit}>
          Add
        </button>
        <button className="concept-input__cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
