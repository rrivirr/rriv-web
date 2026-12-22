import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { LandingPage } from "@/pages/LandingPage";
import { renderWithProviders } from "../helpers/render";

describe("LandingPage", () => {
  it("shows a spinner while the session loads", () => {
    renderWithProviders(<LandingPage />, { auth: { status: "loading" } });
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("redirects an authenticated user to the dashboard", () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/contexts" element={<p>Contexts page</p>} />
      </Routes>,
      { auth: { status: "authenticated" }, route: "/" },
    );
    expect(screen.getByText("Contexts page")).toBeInTheDocument();
  });

  it("renders the marketing content for visitors", () => {
    renderWithProviders(<LandingPage />, { auth: { status: "unauthenticated" } });

    expect(screen.getByRole("heading", { name: /river is at/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Built for watersheds" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create account/ })).toHaveAttribute(
      "href",
      "/signup",
    );
  });

  it("prominently links to the system documentation and GitHub", () => {
    renderWithProviders(<LandingPage />, { auth: { status: "unauthenticated" } });

    const docs = screen.getByRole("link", { name: /System documentation/ });
    expect(docs).toHaveAttribute("href", "https://rriv.gitbook.io/rriv-documentation/");
    expect(docs).toHaveAttribute("target", "_blank");
    expect(docs).toHaveAttribute("rel", "noreferrer");
    expect(docs).toHaveClass("btn-ghost");

    const github = screen.getByRole("link", { name: /RRIV on GitHub/ });
    expect(github).toHaveAttribute("href", "https://github.com/rrivirr");
    expect(github).toHaveAttribute("target", "_blank");
    expect(github).toHaveAttribute("rel", "noreferrer");
    expect(github).toHaveClass("btn-ghost");
  });

  it("links to the project pages inside the app", () => {
    renderWithProviders(<LandingPage />, { auth: { status: "unauthenticated" } });

    for (const [name, href] of [
      ["Monitoring", "/monitoring"],
      ["Use cases", "/use-cases"],
      ["Prototyping", "/prototyping"],
      ["Contribute", "/contribute"],
    ]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    expect(screen.queryByRole("link", { name: /Citizen science/i })).not.toBeInTheDocument();
  });
});
