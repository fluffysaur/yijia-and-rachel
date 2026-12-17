import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Pagination } from "./Pagination";

describe("Pagination compact", () => {
    it("renders one slim line with the range and previous and next", () => {
        const onPageChange = vi.fn();
        render(
            <Pagination page={2} pageCount={3} total={120} start={51} end={100} onPageChange={onPageChange} compact />,
        );

        expect(screen.getByText("51–100 of 120")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Page 1" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        expect(onPageChange).toHaveBeenCalledWith(3);
        fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
        expect(onPageChange).toHaveBeenCalledWith(1);
    });

    it("shows only the range when there is a single page and nothing when empty", () => {
        const { rerender, container } = render(
            <Pagination page={1} pageCount={1} total={4} start={1} end={4} onPageChange={vi.fn()} compact />,
        );
        expect(screen.getByText("1–4 of 4")).toBeInTheDocument();
        expect(screen.queryByRole("button")).toBeNull();

        rerender(<Pagination page={1} pageCount={1} total={0} start={0} end={0} onPageChange={vi.fn()} compact />);
        expect(container).toBeEmptyDOMElement();
    });
});
