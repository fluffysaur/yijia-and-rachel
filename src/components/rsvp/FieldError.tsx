/** A message beside the field it is about, announced as soon as it appears. */
export function FieldError({ id, message }: { id?: string; message?: string }) {
    return message ? (
        <p id={id} role="alert" className="mt-2 text-base text-plum">
            {message}
        </p>
    ) : null;
}
