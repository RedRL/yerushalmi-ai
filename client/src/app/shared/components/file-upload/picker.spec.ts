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
  await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(1));
  expect(received.mock.calls[0][0].map((file: File) => file.size)).toEqual([6, 4]);
});

it('reports a stalled read and releases the picker for another selection', async () => {
  const { input, received, component } = picker();
  vi.useFakeTimers();
  vi.spyOn(FileReader.prototype, 'readAsArrayBuffer').mockImplementationOnce(() => {});
  Object.defineProperty(input, 'files', { value: [new File(['photo'], 'cloud.jpg')] });
  input.dispatchEvent(new Event('change'));
  await vi.advanceTimersByTimeAsync(30001);
  expect(component.allErrors().join()).toContain('cloud.jpg');
  expect(component.isImporting()).toBe(false);
  expect(received).not.toHaveBeenCalled();
  vi.useRealTimers();
  input.dispatchEvent(new Event('input'));
  await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(1));
});

it('shows a single photo after returning from the picker and passes its copy to upload', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Photos);
  const photos = fixture.componentInstance;
  vi.spyOn(photos, 'refreshList').mockImplementation(() => {});
  const send = vi.spyOn(photos, 'send').mockImplementation(() => {});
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
  await vi.waitFor(() => expect(photos.waiting.length).toBe(1));
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelectorAll('.file-upload__tile')).toHaveLength(1);
  expect(photos.waiting[0]).not.toBe(original);
  photos.submitFiles();
  expect(send).toHaveBeenCalledTimes(1);
});
