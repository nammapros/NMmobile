package com.nammapros.restorecredentials

import android.content.Context
import android.os.Build
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CreateRestoreCredentialRequest
import androidx.credentials.CreateRestoreCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetRestoreCredentialOption
import androidx.credentials.RestoreCredential
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.credentials.exceptions.restorecredential.E2eeUnavailableException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Android Restore Credentials (Credential Manager) for the NMPRO Partner app.
 *
 * create(): after sign-in, stores a restore key (WebAuthn) that Android backs up and moves to the partner's next phone.
 * get():    on a new phone, returns the restore key's signed assertion, or null when there is none.
 * clear():  deletes the restore key (sign-out, account deletion).
 *
 * The marker file lives in noBackupFilesDir, so it never moves to a new phone: it tells the app that this install
 * already registered its key with the server (and which one), as Android's guide recommends.
 */
class RestoreCredentialsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val marker: File
    get() = File(context.noBackupFilesDir, "nmpro_restore_credential")

  private fun manager() = CredentialManager.create(context)

  private fun uiContext(): Context = appContext.currentActivity ?: context

  override fun definition() = ModuleDefinition {
    Name("RestoreCredentials")

    // Restore Credentials work on Android 9 (API 28) and later.
    Function("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.P }

    Function("getMarker") { if (marker.exists()) marker.readText().ifEmpty { null } else null }

    Function("setMarker") { credentialId: String? ->
      if (credentialId.isNullOrEmpty()) marker.delete() else marker.writeText(credentialId)
      Unit
    }

    AsyncFunction("create") Coroutine { requestJson: String ->
      val response = try {
        manager().createCredential(uiContext(), CreateRestoreCredentialRequest(requestJson))
      } catch (e: E2eeUnavailableException) {
        // No screen lock or backup account: the key can still move by cable / Wi-Fi Direct device-to-device setup.
        manager().createCredential(uiContext(), CreateRestoreCredentialRequest(requestJson, isCloudBackupEnabled = false))
      } catch (e: Exception) {
        throw CodedException("E_RESTORE_CREATE", e.message ?: "Could not create the restore key", e)
      }
      (response as? CreateRestoreCredentialResponse)?.responseJson
        ?: throw CodedException("E_RESTORE_CREATE", "Unexpected response type", null)
    }

    AsyncFunction("get") Coroutine { requestJson: String ->
      try {
        val result = manager().getCredential(uiContext(), GetCredentialRequest(listOf(GetRestoreCredentialOption(requestJson))))
        (result.credential as? RestoreCredential)?.authenticationResponseJson
      } catch (e: NoCredentialException) {
        null
      } catch (e: GetCredentialException) {
        // Older Google Play services, no provider, interrupted…: the partner signs in with a phone code instead.
        null
      }
    }

    AsyncFunction("clear") Coroutine { ->
      marker.delete()
      try {
        manager().clearCredentialState(ClearCredentialStateRequest(ClearCredentialStateRequest.TYPE_CLEAR_RESTORE_CREDENTIAL))
      } catch (e: Exception) {
        // Nothing to clear, or no provider on this phone.
      }
      Unit
    }
  }
}
