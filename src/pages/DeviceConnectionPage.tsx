import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { parseApplyParam } from "@/api/library";
import { BoardHeader } from "@/components/connect/BoardHeader";
import { BootloaderPanel } from "@/components/connect/BootloaderPanel";
import { ConnectPanel } from "@/components/connect/ConnectPanel";
import { ConsoleTab } from "@/components/connect/ConsoleTab";
import { DataloggerTab } from "@/components/connect/DataloggerTab";
import { FirmwareProgressCard, FirmwareTab } from "@/components/connect/FirmwareInstall";
import { DiagnosticsButton } from "@/components/connect/DiagnosticsButton";
import { ResetNoticeCard } from "@/components/connect/Resets";
import { LibraryApplyTab } from "@/components/connect/LibraryApplyTab";
import { LiveTab } from "@/components/connect/LiveTab";
import { OverviewTab } from "@/components/connect/OverviewTab";
import { SensorsTab } from "@/components/connect/SensorsTab";
import { SetupStep } from "@/components/connect/SetupStep";
import {
  Callout,
  type Feedback,
  FeedbackCallout,
  StatusDot,
  TabPanel,
  Tabs,
} from "@/components/connect/ui";
import { useBoardLink } from "@/components/connect/useBoardLink";
import { EmptyState } from "@/components/EmptyState";
import { isWebSerialSupported, useSerialConnection } from "@/serial";

type Tab = "overview" | "sensors" | "datalogger" | "library" | "live" | "console" | "firmware";

export function DeviceConnectionPage() {
  if (!isWebSerialSupported()) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
        <EmptyState
          title="Connect a board"
          description="This browser does not support Web Serial. Use Chrome, Edge or another Chromium-based browser to connect a board."
        />
      </div>
    );
  }
  return <DeviceConnection />;
}

/**
 * Connect → (provision → bind → place in a context) → board workspace.
 *
 * Connecting reads the board and binds it to the account like
 * `rrivctl connect`. The workspace (the serial tools that don't need probe-rs)
 * only opens once the board is confirmed as the user's; until then the setup
 * step explains what's needed.
 */
function DeviceConnection() {
  const serial = useSerialConnection();
  const link = useBoardLink(serial);
  const [searchParams] = useSearchParams();
  const applyParam = searchParams.get("apply");
  /** `?apply=<kind>:<id>:<version>` from a library page: open that config ready to apply. */
  const applyRequest = useMemo(() => parseApplyParam(applyParam), [applyParam]);
  const firstTab: Tab = applyRequest ? "library" : "overview";
  const [tab, setTab] = useState<Tab>(firstTab);
  const [skippedSetup, setSkippedSetup] = useState(false);
  const [setupResult, setSetupResult] = useState<Feedback | null>(null);
  const [resetApplyActive, setResetApplyActive] = useState(false);
  const [resetWorkspaceHold, setResetWorkspaceHold] = useState(false);
  const applyingConfigReset = resetApplyActive || resetWorkspaceHold;
  const onResetActiveChange = (active: boolean) => {
    setResetApplyActive(active);
    if (active) setResetWorkspaceHold(true);
  };

  // Keep the workspace (and the apply results) mounted briefly after the
  // reset apply finishes while the board's ownership/details settle.
  useEffect(() => {
    if (resetApplyActive || !resetWorkspaceHold) return;
    if (
      serial.status !== "connected" ||
      link.stage === "ready" ||
      link.stage === "no-context"
    ) {
      setResetWorkspaceHold(false);
    }
  }, [resetApplyActive, resetWorkspaceHold, serial.status, link.stage]);

  const serialNumber = serial.info?.serialNumber ?? null;
  // A different board (or a fresh connection) starts setup over.
  useEffect(() => {
    setSkippedSetup(false);
    setSetupResult(null);
    setTab(firstTab);
    // Only a new board or connection resets the tab, not a change of link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialNumber, serial.activePort]);

  const client = serial.client;
  if (serial.status === "bootloader" && client) {
    return (
      <Page>
        <FirmwareProgressCard serial={serial} />
        <ResetNoticeCard link={link} />
        <BootloaderPanel serial={serial} />
        <ConsoleTab
          client={client}
          transcript={serial.transcript}
          onClear={serial.clearTranscript}
          locked={false}
          inBootloader
        />
      </Page>
    );
  }
  if ((serial.status !== "connected" || !client) && !applyingConfigReset) {
    return (
      <Page>
        <FirmwareProgressCard serial={serial} />
        <ResetNoticeCard link={link} />
        <ConnectPanel serial={serial} link={link} />
      </Page>
    );
  }

  // Only an owned board without a context may be used before setup finishes.
  const showWorkspace =
    applyingConfigReset ||
    link.stage === "ready" ||
    (link.stage === "no-context" && skippedSetup);
  // Streaming mode floods the line; keep request/response tools out of its way.
  const locked = serial.watching;

  const tabs = [
    { id: "overview" as const, label: "Overview" },
    { id: "sensors" as const, label: "Sensors" },
    { id: "datalogger" as const, label: "Datalogger" },
    { id: "library" as const, label: "From library" },
    {
      id: "live" as const,
      label: "Live data",
      badge: serial.watching ? <StatusDot tone="brand" /> : undefined,
    },
    { id: "console" as const, label: "Console" },
    { id: "firmware" as const, label: "Firmware" },
  ];

  return (
    <Page>
      <BoardHeader serial={serial} link={link} />
      <FirmwareProgressCard serial={serial} history={link.firmwareHistory} />
      <ResetNoticeCard link={link} />

      {serial.restart ? (
        <Callout
          tone={serial.restart.kind === "crash" ? "warning" : "info"}
          action={
            <button
              type="button"
              className="text-xs text-accent hover:underline"
              onClick={serial.dismissRestart}
            >
              Dismiss
            </button>
          }
        >
          {serial.restart.kind === "crash"
            ? `The board crashed${serial.restart.message ? ` (${serial.restart.message})` : ""} and restarted. It's reconnected and its details were re-read.`
            : "The board restarted. Its details were re-read and its clock re-synced."}
        </Callout>
      ) : null}

      {!showWorkspace ? (
        <SetupStep
          serial={serial}
          link={link}
          onSkip={() => setSkippedSetup(true)}
          onComplete={setSetupResult}
        />
      ) : (
        <>
          <FeedbackCallout feedback={setupResult} />
          {link.stage === "no-context" ? (
            <Callout
              tone="info"
              action={
                <button
                  type="button"
                  className="text-xs text-accent hover:underline"
                  onClick={() => setSkippedSetup(false)}
                >
                  Finish setup
                </button>
              }
            >
              Not in a context yet. Changes are applied to the board but not synced to the cloud.
            </Callout>
          ) : null}
          {locked && tab !== "live" ? (
            <Callout tone="info">Stop live data to read or change the board's config.</Callout>
          ) : null}

          <Tabs
            tabs={tabs}
            value={tab}
            onChange={(next) => {
              if (!applyingConfigReset) setTab(next);
            }}
          />
          <TabPanel id={tab}>
            {tab === "overview" ? <OverviewTab serial={serial} link={link} locked={locked} /> : null}
            {tab === "sensors" && client ? <SensorsTab client={client} link={link} locked={locked} /> : null}
            {tab === "datalogger" ? <DataloggerTab serial={serial} link={link} locked={locked} /> : null}
            {tab === "library" ? (
              <LibraryApplyTab
                serial={serial}
                link={link}
                locked={locked}
                request={applyRequest}
                onResetActiveChange={onResetActiveChange}
              />
            ) : null}
            {tab === "live" ? <LiveTab serial={serial} /> : null}
            {tab === "firmware" ? <FirmwareTab serial={serial} locked={locked} /> : null}
            {tab === "console" && client ? (
              <ConsoleTab
                client={client}
                transcript={serial.transcript}
                onClear={serial.clearTranscript}
                locked={locked}
                extraAction={<DiagnosticsButton serial={serial} link={link} />}
              />
            ) : null}
          </TabPanel>
        </>
      )}
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-lg font-semibold text-fg">Connect a board</h1>
        <p className="mt-1 text-sm text-fg-subtle">
          Set up, configure and watch a RRIV board over USB, right from the browser.
        </p>
      </header>
      {children}
    </div>
  );
}
