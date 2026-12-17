import { type Signal, useSignal } from "@preact/signals";
import Switch from "../components/Switch.tsx";
import type { HostSignupStatus } from "../lib/account-hosts.ts";

type LocationInferenceState = "idle" | "ok" | "error";

interface RegisterValues {
  host: string;
  displayName: string;
  description: string;
  dataLocation: string;
  inferredLocation: string;
  inferredLocationSource: string;
  inferredLocationCheckedAt: number | null;
  inferredLocationEvidenceJson: string;
  inferenceMessage: string;
  inferenceState: LocationInferenceState;
  homepageUrl: string;
  signupUrl: string;
  serviceEndpoint: string;
  accountManagementUrl: string;
  supportUrl: string;
  signupStatus: HostSignupStatus;
  avatarUrl: string | null;
  bskyProfileVisible: boolean;
}

interface Props {
  values: RegisterValues;
  hasOAuthSession: boolean;
}

const SIGNUP_STATUSES: Array<{
  value: HostSignupStatus;
  label: string;
}> = [
  { value: "open", label: "Open to everyone" },
  { value: "invite_required", label: "Invite only" },
  { value: "closed", label: "Closed" },
  { value: "unknown", label: "Not sure yet" },
];

export default function HostRegisterForm(
  { values, hasOAuthSession }: Props,
) {
  const avatarPreview = useSignal<string | null>(values.avatarUrl);
  const host = useSignal(values.host);
  const displayName = useSignal(values.displayName);
  const homepageUrl = useSignal(values.homepageUrl);
  const signupUrl = useSignal(values.signupUrl);
  const serviceEndpoint = useSignal(values.serviceEndpoint);
  const accountManagementUrl = useSignal(values.accountManagementUrl);
  const supportUrl = useSignal(values.supportUrl);
  const signupStatus = useSignal(values.signupStatus);
  const description = useSignal(values.description);
  const dataLocation = useSignal(values.dataLocation);
  const inferredLocation = useSignal(values.inferredLocation);
  const inferredLocationSource = useSignal(values.inferredLocationSource);
  const inferredLocationCheckedAt = useSignal(
    values.inferredLocationCheckedAt,
  );
  const inferredLocationEvidenceJson = useSignal(
    values.inferredLocationEvidenceJson,
  );
  const inferenceState = useSignal<LocationInferenceState>(
    values.inferenceState,
  );
  const inferenceMessage = useSignal(values.inferenceMessage);
  const bskyProfileVisible = useSignal(values.bskyProfileVisible);

  function onAvatarChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    avatarPreview.value = URL.createObjectURL(file);
  }

  function clearInference() {
    inferredLocation.value = "";
    inferredLocationSource.value = "";
    inferredLocationCheckedAt.value = null;
    inferredLocationEvidenceJson.value = "";
    inferenceState.value = "idle";
    inferenceMessage.value = "";
  }

  return (
    <form method="POST" encType="multipart/form-data">
      <h2 class="list-title">Public Profile</h2>
      <div class="list">
        <label class="cell cell-go claim-picture">
          <span class="cell-main">
            Picture
            <small>
              {values.avatarUrl
                ? "From your Bluesky profile. Choose another to replace it."
                : "PNG, JPEG or WebP, up to 1 MB."}
            </small>
          </span>
          <span class="app-icon" aria-hidden="true">
            {avatarPreview.value
              ? (
                <img
                  src={avatarPreview.value}
                  alt=""
                  width="64"
                  height="64"
                />
              )
              : (
                <b>
                  {displayName.value.trim().slice(0, 1).toUpperCase() || "A"}
                </b>
              )}
          </span>
          <input
            type="file"
            name="avatarUpload"
            accept="image/png,image/jpeg,image/webp"
            onChange={onAvatarChange}
          />
        </label>
        <TextRow
          label="Name"
          name="displayName"
          value={displayName}
          placeholder="My Host"
          required
          maxLength={80}
          autoComplete="organization"
        />
        <TextRow
          label="Website"
          name="homepageUrl"
          type="url"
          value={homepageUrl}
          onValue={(value) => {
            if (!serviceEndpoint.value) {
              serviceEndpoint.value = originFromUrl(value);
              clearInference();
            }
          }}
          placeholder="https://example.com"
          autoComplete="url"
        />
        <div class="cell cell-stack">
          <label for="register-description">About</label>
          <textarea
            id="register-description"
            name="description"
            rows={4}
            maxLength={600}
            placeholder="Who it’s for, in a sentence or two"
            value={description.value}
            onInput={(event) => description.value = event.currentTarget.value}
          >
            {description.value}
          </textarea>
        </div>
        <label class="cell">
          <span class="cell-main">
            Show Bluesky Profile
            <small>Adds a link to the host’s page.</small>
          </span>
          <input
            type="checkbox"
            name="bskyProfileVisible"
            value="1"
            checked={bskyProfileVisible.value}
            onChange={(event) =>
              bskyProfileVisible.value = event.currentTarget.checked}
          />
          <Switch />
        </label>
      </div>
      <input type="hidden" name="bskyProfileVisible" value="0" />
      <p class="list-note">
        Only the name is required. Web addresses have to be public, and start
        with https://.{!hasOAuthSession &&
          " A picture needs a real login, not a local test account."}
      </p>

      <h2 class="list-title">Server</h2>
      <div class="list">
        <TextRow
          label="Domain"
          name="host"
          value={host}
          onValue={clearInference}
          placeholder="my-host.test"
          note="register-server-note"
          required
          autoComplete="off"
          spellcheck={false}
        />
        <TextRow
          label="Address"
          name="serviceEndpoint"
          type="url"
          value={serviceEndpoint}
          onValue={clearInference}
          placeholder="https://pds.example.com"
          note="register-server-note"
          required
        />
        <TextRow
          label="Account Page"
          name="accountManagementUrl"
          type="url"
          value={accountManagementUrl}
          placeholder="https://pds.example.com/account"
          note="register-server-note"
        />
      </div>
      <p class="list-note" id="register-server-note">
        The address is this host’s own server, even if your account lives
        somewhere else. The account page is optional: it’s where people change
        passwords, sessions, and connected apps.
      </p>

      <h2 class="list-title">Joining</h2>
      <div class="list">
        <div class="cell">
          <label for="register-signupStatus">Sign-Up</label>
          <select
            id="register-signupStatus"
            name="signupStatus"
            value={signupStatus.value}
            onChange={(event) =>
              signupStatus.value = event.currentTarget
                .value as HostSignupStatus}
          >
            {SIGNUP_STATUSES.map((status) => (
              <option
                key={status.value}
                value={status.value}
                selected={signupStatus.value === status.value}
              >
                {status.label}
              </option>
            ))}
          </select>
        </div>
        <TextRow
          label="Sign-Up Page"
          name="signupUrl"
          type="url"
          value={signupUrl}
          placeholder="https://example.com/join"
          note="register-joining-note"
          autoComplete="url"
        />
        <TextRow
          label="Help Page"
          name="supportUrl"
          type="url"
          value={supportUrl}
          placeholder="https://example.com/help"
          note="register-joining-note"
        />
      </div>
      <p class="list-note" id="register-joining-note">
        Both pages are optional. Link straight to where people create an account
        or ask for an invite.
      </p>

      <h2 class="list-title">Data Location</h2>
      <div class="list">
        <TextRow
          label="Location"
          name="dataLocation"
          value={dataLocation}
          placeholder="Europe"
          note="register-location-note"
          maxLength={120}
        />
        <button
          type="submit"
          name="action"
          value="infer_location"
          formNoValidate
          class="cell cell-go"
        >
          <span class="cell-main">Guess from the Server</span>
        </button>
      </div>
      {inferenceMessage.value && (
        <p
          class={`list-note${
            inferenceState.value === "error" ? " cell-error" : ""
          }`}
          aria-live="polite"
        >
          {inferenceMessage.value}
        </p>
      )}
      <p class="list-note" id="register-location-note">
        Optional. Say where account data is kept, if you share that. A guess
        uses the server’s network address, so it doesn’t prove where the data
        is.
      </p>
      <input
        type="hidden"
        name="inferredLocation"
        value={inferredLocation.value}
      />
      <input
        type="hidden"
        name="inferredLocationSource"
        value={inferredLocationSource.value}
      />
      <input
        type="hidden"
        name="inferredLocationCheckedAt"
        value={inferredLocationCheckedAt.value?.toString() ?? ""}
      />
      <input
        type="hidden"
        name="inferredLocationEvidenceJson"
        value={inferredLocationEvidenceJson.value}
      />

      <button type="submit" class="gel gel-block">Create Host</button>
    </form>
  );
}

/** One line of the form: the label on the left, the answer beside it. */
function TextRow(
  { label, name, value, onValue, note, type = "text", ...rest }: {
    label: string;
    name: string;
    value: Signal<string>;
    onValue?: (value: string) => void;
    note?: string;
    type?: "text" | "url";
    placeholder: string;
    required?: boolean;
    maxLength?: number;
    autoComplete?: "organization" | "url" | "off";
    spellcheck?: boolean;
  },
) {
  const id = `register-${name}`;
  return (
    <div class="cell">
      <label for={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={type}
        value={value.value}
        onInput={(event) => {
          value.value = event.currentTarget.value;
          onValue?.(value.value);
        }}
        aria-describedby={note}
        {...rest}
      />
    </div>
  );
}

function originFromUrl(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}
