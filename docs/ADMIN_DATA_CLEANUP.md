# Admin data cleanup

Hey keeps conversation records and voice notes until they are manually deleted. Run cleanup only from an authenticated Supabase session; never expose the secret key in a shell transcript, issue, or chat.

## Remove one conversation

1. Identify the public invitation code and anonymous sender UUID from an authorized admin view.
2. List the matching `highfive_relays` rows and record their non-null `audio_path` values.
3. Delete those objects from the private `hey-voice-notes` bucket.
4. Delete the matching Relay rows where both `invite_code` and `sender_id` match.
5. Delete the matching `highfive_people` row if the sender should be forgotten completely.
6. Verify the conversation API returns no rows and each former voice object returns access denied.

## Remove one device

Delete its invite only after deleting associated storage objects. The database cascades the paired people records, but storage objects are independent and must be removed explicitly.

## Routine maintenance

The `private.highfive_rate_limits` table contains only server-HMAC identifiers. Rows older than one day can be deleted periodically. Back up production data before bulk deletion and verify the exact row count in a transaction before committing.
