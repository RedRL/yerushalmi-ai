import { Photos } from '../../../features/journey/photos';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, expect, it, vi } from 'vitest';
import { FileUploadComponent } from './file-upload.component';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  TestBed.resetTestingModule();
});

function picker() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(FileUploadComponent);
  fixture.componentRef.setInput('accept', '.jpg,.heic');
  fixture.detectChanges();
  const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
  const received = vi.fn();
  fixture.componentInstance.filesSelected.subscribe(received);
  return { input, received, component: fixture.componentInstance };
}

it('imports a picker selection once for input plus change, even if FileList disappears', async () => {
  const { input, received } = picker();
  const files = [new File(['sample'], 'IMG_001.HEIC'), new File(['jpeg'], 'photo.jpg')];
  Object.defineProperty(input, 'files', { value: files });
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('change'));
  files.length = 0;
  await vi.waitFor(() => expect(received.mock.calls.flatMap((call) => call[0])).toHaveLength(2));
  expect(received.mock.calls.flatMap((call) => call[0]).map((file: File) => file.size).sort()).toEqual([4, 6]);
});

it('reports a stalled read and releases the picker for another selection', async () => {
  const { input, received, component } = picker();
  vi.useFakeTimers();
  vi.spyOn(File.prototype, 'arrayBuffer').mockRejectedValueOnce(new Error('unreadable'));
  vi.spyOn(FileReader.prototype, 'readAsArrayBuffer').mockImplementationOnce(() => {});
  const picked = [new File(['photo'], 'cloud.jpg')];
  Object.defineProperty(input, 'files', { configurable: true, value: picked });
  input.dispatchEvent(new Event('change'));
  await vi.advanceTimersByTimeAsync(45001);
  expect(component.allErrors().join()).toContain('cloud.jpg');
  expect(component.isImporting()).toBe(false);
  expect(received).not.toHaveBeenCalled();
  vi.useRealTimers();
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['photo'], 'cloud.jpg')] });
  input.dispatchEvent(new Event('input'));
  await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(1));
});

it('shows a single photo after returning from the picker and passes its copy to upload', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Photos);
  const photos = fixture.componentInstance;
  vi.spyOn(photos, 'refreshList').mockImplementation(() => {});
  const upload = vi.spyOn(photos, 'upload').mockResolvedValue(undefined);
  vi.spyOn(photos, 'refreshGuest').mockResolvedValue(undefined);
  photos.valid = true;
  photos.guestSlots = 1;
  photos.rights = true;
  photos.contributor = 'Test';
  fixture.detectChanges();
  const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
  const original = new File(['photo'], 'IMG_1234.JPG', { type: 'image/jpeg' });
  Object.defineProperty(input, 'files', { value: [original] });
  window.dispatchEvent(new Event('focus'));
  input.dispatchEvent(new Event('change'));
  await vi.waitFor(() => expect(photos.gallery.length).toBe(1));
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelectorAll('.file-upload__tile')).toHaveLength(1);
  expect(photos.gallery[0].name).toBe('IMG_1234.JPG');
  await vi.waitFor(() => expect(upload).toHaveBeenCalled());
});

it('shows placeholders immediately and does not open the picker before permission', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Photos);
  const photos = fixture.componentInstance;
  vi.spyOn(photos, 'refreshList').mockImplementation(() => {});
  photos.valid = true;
  photos.guestSlots = 2;
  photos.rights = false;
  photos.contributor = 'Test';
  fixture.detectChanges();
  photos.onSelectionBlocked();
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('אשרו קודם את הרשות');
  photos.rights = true;
  photos.onFilesChosen([new File(['photo'], 'one.jpg', { type: 'image/jpeg' })]);
  fixture.detectChanges();
  expect(photos.placeholders).toHaveLength(1);
  expect(fixture.nativeElement.querySelectorAll('.file-upload__tile')).toHaveLength(1);
});
